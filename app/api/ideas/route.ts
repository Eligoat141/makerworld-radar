import { NextResponse } from "next/server";
import { getOpenAI } from "@/lib/openai";
import { redis } from "@/lib/redis";

type Model = { title?: string; likes?: number; downloads?: number; prints?: number; collections?: number };
const cacheKey = "makerworld:radar:trending:v1";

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
        const feed = await fetch(feedUrl, {
          headers: { "x-api-key": process.env.MAKERWORLD_DATA_API_KEY },
          signal: AbortSignal.timeout(12000),
        });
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
      model: "gpt-4o-mini", temperature: 0.65, response_format: { type: "json_object" },
      messages: [
        { role: "system", content: `You are an experienced FDM product designer and MakerWorld opportunity researcher. Generate 6 genuinely distinct, specific, buildable 3D-print ideas. Avoid generic filler and copying existing models. Prioritize clear utility, a clever mechanism or customization angle, compact printing, low part count, and a strong demonstration/photo. Consider FDM limits: overhangs, tolerances, bridges, bed size, support removal, strength and material. Use trend sample only as weak directional context; it is a snapshot, not proof of demand. If missing, say nothing about trends. Each idea: title, category, concept, target_user, differentiator, effort ("Easy"|"Medium"|"Hard"), dimensions object with usefulness, audience, originality, printability, effort and makerworld_fit each scored 0-10; score_reason; build_steps (3-5 actionable steps). Compute score from dimensions using usefulness 20%, audience 15%, originality 20%, printability 20%, effort 10%, MakerWorld fit 15%. Generic ideas without a clear twist should score below 70. Return JSON { "ideas": [...] }. Focus: ${focus || "surprising useful everyday FDM projects"}.` },
        { role: "user", content: `MakerWorld trending snapshot (weak context only, not proof of demand):\n${trendContext}` },
      ], max_tokens: 4200,
    });
    const raw = response.choices[0]?.message?.content;
    if (!raw) throw new Error("No ideas returned.");
    const parsed = JSON.parse(raw);
    const ideas = Array.isArray(parsed.ideas) ? parsed.ideas.slice(0, 6).map((idea: Record<string, unknown>) => {
      const d = (idea.dimensions || {}) as Record<string, unknown>;
      const clamp = (v: unknown) => Math.max(0, Math.min(10, Number(v) || 0));
      const dimensions = {
        usefulness: clamp(d.usefulness), audience: clamp(d.audience),
        originality: clamp(d.originality), printability: clamp(d.printability),
        effort: clamp(d.effort), makerworld_fit: clamp(d.makerworld_fit),
      };
      const score = Math.round(dimensions.usefulness * 2 + dimensions.audience * 1.5 +
        dimensions.originality * 2 + dimensions.printability * 2 +
        dimensions.effort + dimensions.makerworld_fit * 1.5);
      return { ...idea, dimensions, score };
    }) : [];
    return NextResponse.json({ ideas, trendContextUsed: trendContext !== "No live trend sample is available. Do not imply these ideas are trending." });
  } catch (error) {
    console.error("[api/ideas] Generation failed:", error);
    const detail = error instanceof Error ? error.message.slice(0, 220) : "Unknown server error";
    return NextResponse.json({ error: `Idea generation failed: ${detail}` }, { status: 500 });
  }
}
