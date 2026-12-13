import { NextResponse } from "next/server";
import { getOpenAI } from "@/lib/openai";
import { redis } from "@/lib/redis";

type Model = { id?: string | number; title?: string; url?: string; likes?: number; downloads?: number; prints?: number; collections?: number; creator?: { name?: string; handle?: string } };
const cacheKey = "makerworld:radar:trending:v1";
const dimensionKeys = ["usefulness", "audience", "originality", "printability", "effort", "makerworld_fit"] as const;

const ideaSchema = {
  type: "object", additionalProperties: false,
  required: ["title", "category", "concept", "target_user", "differentiator", "effort", "dimensions", "score_reason", "makerworld_research", "build_steps"],
  properties: {
    title: { type: "string" }, category: { type: "string" }, concept: { type: "string" },
    target_user: { type: "string" }, differentiator: { type: "string" },
    effort: { type: "string", enum: ["Easy", "Medium", "Hard"] },
    dimensions: { type: "object", additionalProperties: false, required: [...dimensionKeys],
      properties: Object.fromEntries(dimensionKeys.map((key) => [key, { type: "number", minimum: 0, maximum: 10 }])) },
    score_reason: { type: "string" }, makerworld_research: { type: "string" },
    build_steps: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 5 }
  }
};

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const focus = typeof body.focus === "string" ? body.focus.trim().slice(0, 240) : "";
    if (!process.env.OPENAI_API_KEY) return NextResponse.json({ error: "AI generation is not configured yet." }, { status: 503 });
    let models: Model[] = [];
    try {
      const cached = await redis.get<{ models: Model[] }>(cacheKey);
      if (cached?.models?.length) models = cached.models;
      if (!models.length && process.env.MAKERWORLD_DATA_API_KEY) {
        const url = new URL("https://api.api.sh/makerworld/v1/feed");
        url.searchParams.set("feed", "trending"); url.searchParams.set("limit", "30");
        const response = await fetch(url, { headers: { "x-api-key": process.env.MAKERWORLD_DATA_API_KEY }, signal: AbortSignal.timeout(12000) });
        if (response.ok) {
          const data = await response.json();
          models = Array.isArray(data.models) ? data.models : [];
          if (models.length) await redis.set(cacheKey, { models, fetchedAt: new Date().toISOString() }, { ex: 600 });
        }
      }
    } catch { /* keep working, but disclose missing research context */ }
    const research = models.slice(0, 25).map((m, i) =>
      `[${i}] ${m.title || "Untitled"} | creator: ${m.creator?.name || m.creator?.handle || "unknown"} | likes: ${m.likes ?? "n/a"} | downloads: ${m.downloads ?? "n/a"} | prints: ${m.prints ?? "n/a"} | collections: ${m.collections ?? "n/a"} | URL: ${m.url || "not provided"}`
    ).join("\n") || "No MakerWorld sample available. Do not claim platform research was completed.";
    const response = await getOpenAI().chat.completions.create({
      model: "gpt-4o-mini", temperature: 0.25,
      response_format: { type: "json_schema", json_schema: { name: "makerworld_ideas", strict: true, schema: {
        type: "object", additionalProperties: false, required: ["ideas"],
        properties: { ideas: { type: "array", minItems: 6, maxItems: 6, items: ideaSchema } }
      } } },
      messages: [
        { role: "system", content: `You are a skeptical senior FDM product designer and MakerWorld market researcher. Generate exactly 6 distinct, concrete, exciting 3D-printable project ideas. MakerWorld is both a practical-printing platform and a fun/creative platform. Usefulness is not the only kind of value: fidgets, print-in-place mechanisms, puzzles, toys, games, desk toys, collectibles, clever gifts, satisfying mechanisms, and decorative prints can be excellent ideas when original, enjoyable, well-designed, and printable. Create a balanced mix: at least 2 fun-first/entertainment ideas, at least 2 practical/usefulness-first ideas, and the remaining 2 may be hybrid or creative. Research playful categories and mechanisms as well as functional prints. Research the supplied MakerWorld trending sample before ideating. Look for repeated product formats, fun interactions, user appeal, visible gaps, and categories with maker interest. Do not focus only on problem-solving utility. Distinguish observed evidence from guesses. Do not copy existing models or merely rename them. For each idea, makerworld_research must briefly name the relevant pattern(s) from the sample (exact title if relevant), explain what the sample suggests, and identify a specific gap/differentiator. If no sample exists, say research data was unavailable; never invent examples or metrics. Counts are popularity signals, not sales or proof of unmet demand. Do not claim exhaustive MakerWorld search.

Do not flatter the user or optimize for high scores. Avoid generic saturated objects unless there is a defensible improvement. Scores from 0-10:
usefulness (overall value): score practical problem-solving OR entertainment/joy fairly. A fun-first fidget, puzzle, toy, game, or satisfying mechanism can earn 8-10 if it delivers a distinctive, compelling experience; do not penalize it for not solving an everyday problem. Practical prints can also score highly when they meaningfully help their intended user.
audience: 0 no identifiable audience, 5 a plausible niche, 8 a clear community/audience with strong appeal, 10 exceptionally broad appeal supported by evidence. Niche hobby audiences are valid; do not require mass-market utility.
originality: 0 common/near-copy, 5 modest twist, 8 distinctive mechanism/system, 10 genuinely unusual.
printability: 0 impractical on ordinary FDM, 5 significant risks, 8 straightforward with manageable tests, 10 robust and print-friendly.
effort: higher means easier: 0 exceptionally difficult, 5 moderate CAD/testing, 8 manageable hobby project, 10 very simple.
makerworld_fit: 0 poor fit, 5 some maker interest, 8 strong demo/remix potential, 10 exceptional fit with defensible evidence.

Weighted score: usefulness 20%, audience 15%, originality 20%, printability 20%, effort 10%, MakerWorld fit 15%. Be conservative but fair to fun concepts. Generic organizers, phone stands, clips, hooks and holders usually score 40-65 without substantial differentiation. Generic fidgets or toys also need a distinctive mechanism, interaction, theme, or presentation to score highly. 80+ should be uncommon; 90+ rare. Include limitations in score_reason. Consider FDM tolerances, overhangs, bridges, supports, strength, bed size, print time, parts and assembly. Prefer low part count and no extra hardware. Build steps must be actionable. Focus: ${focus || "a balanced mix of original fun prints, fidgets, puzzles, toys, creative desk prints, and useful everyday FDM projects"}.` },
        { role: "user", content: `MakerWorld trending research sample (up to 25 public feed items; not exhaustive):\n${research}` }
      ],
      max_tokens: 6000,
    });
    const raw = response.choices[0]?.message?.content;
    if (!raw) throw new Error("The AI returned an empty idea list.");
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.ideas) || parsed.ideas.length !== 6) throw new Error("The AI did not return six complete ideas. Please try again.");
    const ideas = parsed.ideas.map((idea: Record<string, unknown>) => {
      const d = idea.dimensions as Record<string, unknown> | undefined;
      if (!d || dimensionKeys.some((key) => typeof d[key] !== "number" || !Number.isFinite(d[key]) || Number(d[key]) < 0 || Number(d[key]) > 10)) throw new Error("The AI returned incomplete scoring data. Please try again.");
      const dimensions = Object.fromEntries(dimensionKeys.map((key) => [key, Number(d[key])])) as Record<string, number>;
      const score = Math.round(dimensions.usefulness * 2 + dimensions.audience * 1.5 + dimensions.originality * 2 + dimensions.printability * 2 + dimensions.effort + dimensions.makerworld_fit * 1.5);
      return { ...idea, dimensions, score };
    });
    return NextResponse.json({ ideas, makerworldResearchUsed: models.length > 0, researchSampleSize: models.length });
  } catch (error) {
    console.error("[api/ideas] Generation failed:", error);
    const detail = error instanceof Error ? error.message.slice(0, 220) : "Unknown server error";
    return NextResponse.json({ error: `Idea generation failed: ${detail}` }, { status: 500 });
  }
}
