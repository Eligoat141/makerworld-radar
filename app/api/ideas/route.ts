import { NextResponse } from "next/server";
import { getOpenAI } from "@/lib/openai";
import { redis } from "@/lib/redis";

type Model = { title?: string; likes?: number; downloads?: number; prints?: number; collections?: number };
const cacheKey = "makerworld:radar:trending:v1";
const dimensionKeys = ["usefulness", "audience", "originality", "printability", "effort", "makerworld_fit"] as const;

const ideaSchema = {
  type: "object",
  additionalProperties: false,
  required: ["title", "category", "concept", "target_user", "differentiator", "effort", "dimensions", "score_reason", "build_steps"],
  properties: {
    title: { type: "string" }, category: { type: "string" }, concept: { type: "string" },
    target_user: { type: "string" }, differentiator: { type: "string" },
    effort: { type: "string", enum: ["Easy", "Medium", "Hard"] },
    dimensions: {
      type: "object", additionalProperties: false, required: [...dimensionKeys],
      properties: Object.fromEntries(dimensionKeys.map((key) => [key, { type: "number", minimum: 0, maximum: 10 }]))
    },
    score_reason: { type: "string" }, build_steps: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 5 }
  }
};

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const focus = typeof body.focus === "string" ? body.focus.trim().slice(0, 240) : "";
    if (!process.env.OPENAI_API_KEY) return NextResponse.json({ error: "AI generation is not configured yet." }, { status: 503 });
    let trendContext = "No live trend sample is available. Do not imply these ideas are trending.";
    try {
      let models: Model[] = [];
      const cached = await redis.get<{ models: Model[] }>(cacheKey);
      if (cached?.models?.length) models = cached.models;
      if (!models.length && process.env.MAKERWORLD_DATA_API_KEY) {
        const feedUrl = new URL("https://api.api.sh/makerworld/v1/feed");
        feedUrl.searchParams.set("feed", "trending");
        feedUrl.searchParams.set("limit", "30");
        const feed = await fetch(feedUrl, { headers: { "x-api-key": process.env.MAKERWORLD_DATA_API_KEY }, signal: AbortSignal.timeout(12000) });
        if (feed.ok) {
          const payload = await feed.json();
          models = Array.isArray(payload.models) ? payload.models : [];
          if (models.length) await redis.set(cacheKey, { models, fetchedAt: new Date().toISOString() }, { ex: 600 });
        }
      }
      if (models.length) trendContext = models.slice(0, 18).map((m) =>
        `Model: ${m.title || "Untitled"} | likes: ${m.likes ?? "n/a"} | downloads: ${m.downloads ?? "n/a"} | prints: ${m.prints ?? "n/a"}`
      ).join("\n");
    } catch { /* continue without trend context */ }

    const response = await getOpenAI().chat.completions.create({
      model: "gpt-4o-mini", temperature: 0.35,
      response_format: { type: "json_schema", json_schema: { name: "makerworld_ideas", strict: true, schema: {
        type: "object", additionalProperties: false, required: ["ideas"],
        properties: { ideas: { type: "array", minItems: 6, maxItems: 6, items: ideaSchema } }
      } } },
      messages: [
        { role: "system", content: `Act as a skeptical senior FDM product designer and MakerWorld reviewer. Generate exactly 6 distinct, concrete, genuinely useful 3D-printable project ideas. Do not flatter the user or optimize for high scores. Optimize for real-world usefulness and buildability, not exciting wording. Avoid generic saturated objects unless there is a defensible, specific improvement. Do not copy named models from the trend sample.

Score each dimension honestly from 0 to 10:
- usefulness: 0 = no clear problem; 5 = modest convenience; 8 = solves a frequent, meaningful problem; 10 = unusually valuable.
- audience: 0 = no identifiable user; 5 = narrow but plausible group; 8 = clear sizeable group; 10 = broad proven need (do not assume proof).
- originality: 0 = near-copy/common commodity; 5 = familiar concept with a modest twist; 8 = distinctive mechanism or system; 10 = genuinely unusual and defensible.
- printability: 0 = impractical on ordinary FDM; 5 = significant tolerance/support/material risks; 8 = straightforward with manageable tests; 10 = especially robust and print-friendly.
- effort: higher means easier: 0 = exceptionally difficult; 5 = moderate CAD/testing; 8 = manageable hobby project; 10 = very simple.
- makerworld_fit: 0 = poor fit; 5 = some maker interest; 8 = strong visual/demo and remix potential; 10 = exceptional fit supported by a clear reason.

Use weighted score: usefulness 20%, audience 15%, originality 20%, printability 20%, effort 10%, MakerWorld fit 15%. Be conservative. Generic desk organizers, phone stands, clips, hooks, and holders usually score 45-70 unless the differentiator is substantial. Do not award 80+ unless several dimensions are genuinely strong; 90+ should be rare. Explain the main limitation in score_reason. Scores are estimates, not market research. Trend data is weak context only, never proof of demand. Consider overhangs, tolerances, bridges, supports, strength, bed size, print time, part count and assembly. Prefer low part count and no extra hardware. Provide 3-5 actionable build steps. Focus: ${focus || "underexplored useful everyday FDM projects"}.` },
        { role: "user", content: `MakerWorld trending snapshot (weak context only, not proof of demand):\n${trendContext}` }
      ],
      max_tokens: 5000,
    });
    const raw = response.choices[0]?.message?.content;
    if (!raw) throw new Error("The AI returned an empty idea list.");
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.ideas) || parsed.ideas.length !== 6) throw new Error("The AI did not return six complete ideas. Please try again.");
    const ideas = parsed.ideas.map((idea: Record<string, unknown>) => {
      const d = idea.dimensions as Record<string, unknown> | undefined;
      if (!d || dimensionKeys.some((key) => typeof d[key] !== "number" || !Number.isFinite(d[key]) || Number(d[key]) < 0 || Number(d[key]) > 10)) {
        throw new Error("The AI returned incomplete scoring data. No zero scores were substituted; please try again.");
      }
      const dimensions = Object.fromEntries(dimensionKeys.map((key) => [key, Number(d[key])])) as Record<string, number>;
      const score = Math.round(dimensions.usefulness * 2 + dimensions.audience * 1.5 +
        dimensions.originality * 2 + dimensions.printability * 2 + dimensions.effort + dimensions.makerworld_fit * 1.5);
      return { ...idea, dimensions, score };
    });
    return NextResponse.json({ ideas, trendContextUsed: trendContext !== "No live trend sample is available. Do not imply these ideas are trending." });
  } catch (error) {
    console.error("[api/ideas] Generation failed:", error);
    const detail = error instanceof Error ? error.message.slice(0, 220) : "Unknown server error";
    return NextResponse.json({ error: `Idea generation failed: ${detail}` }, { status: 500 });
  }
}
