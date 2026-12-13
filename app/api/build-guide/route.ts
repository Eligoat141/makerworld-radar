import { NextResponse } from "next/server";
import { getOpenAI } from "@/lib/openai";
import { redis } from "@/lib/redis";

type Model = { title?: string; url?: string; likes?: number; downloads?: number; prints?: number; collections?: number; creator?: { name?: string; handle?: string } };
const cacheKey = "makerworld:radar:trending:v1";
const safeMakerWorldUrl = (value?: string) => {
  if (!value) return undefined;
  try { const url = new URL(value); return url.protocol === "https:" && (url.hostname === "makerworld.com" || url.hostname.endsWith(".makerworld.com")) ? url.toString() : undefined; }
  catch { return undefined; }
};

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const title = typeof body.title === "string" ? body.title.trim().slice(0, 180) : "";
    const concept = typeof body.concept === "string" ? body.concept.trim().slice(0, 1000) : "";
    const steps = Array.isArray(body.steps) ? body.steps.slice(0, 6).join("\n") : "";
    if (!title) return NextResponse.json({ error: "Choose an idea first." }, { status: 400 });
    if (!process.env.OPENAI_API_KEY) return NextResponse.json({ error: "AI build guides are not configured yet." }, { status: 503 });

    let models: Model[] = [];
    try {
      const cached = await redis.get<{ models: Model[] }>(cacheKey);
      if (cached?.models?.length) models = cached.models;
      if (!models.length && process.env.MAKERWORLD_DATA_API_KEY) {
        const url = new URL("https://api.api.sh/makerworld/v1/feed");
        url.searchParams.set("feed", "trending"); url.searchParams.set("limit", "30");
        const feed = await fetch(url, { headers: { "x-api-key": process.env.MAKERWORLD_DATA_API_KEY }, signal: AbortSignal.timeout(12000) });
        if (feed.ok) {
          const data = await feed.json();
          models = Array.isArray(data.models) ? data.models : [];
          if (models.length) await redis.set(cacheKey, { models, fetchedAt: new Date().toISOString() }, { ex: 600 });
        }
      }
    } catch { /* build guide remains available without research */ }
    const researchModels = models.slice(0, 12);
    const researchContext = researchModels.map((m, i) =>
      `[${i}] ${m.title || "Untitled"} | likes ${m.likes ?? "n/a"} | downloads ${m.downloads ?? "n/a"} | prints ${m.prints ?? "n/a"} | collections ${m.collections ?? "n/a"}`
    ).join("\n") || "No MakerWorld research sample is available. Do not invent examples.";

    const response = await getOpenAI().chat.completions.create({
      model: "gpt-4o-mini", temperature: 0.25, response_format: { type: "json_schema", json_schema: { name: "fusion_build_guide", strict: true, schema: {
        type: "object", additionalProperties: false,
        required: ["feasibility_note", "materials_and_parts", "design_plan", "print_plan", "test_and_refine", "likely_challenges", "reference_lessons"],
        properties: {
          feasibility_note: { type: "string" },
          materials_and_parts: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 8 },
          design_plan: { type: "array", minItems: 6, maxItems: 9, items: { type: "object", additionalProperties: false, required: ["title", "detail"], properties: { title: { type: "string" }, detail: { type: "string" } } } },
          print_plan: { type: "array", minItems: 3, maxItems: 5, items: { type: "object", additionalProperties: false, required: ["title", "detail"], properties: { title: { type: "string" }, detail: { type: "string" } } } },
          test_and_refine: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 5 },
          likely_challenges: { type: "array", items: { type: "string" }, minItems: 2, maxItems: 4 },
          reference_lessons: { type: "array", minItems: 0, maxItems: 3, items: { type: "object", additionalProperties: false, required: ["source_index", "lesson"], properties: { source_index: { type: "integer", minimum: 0, maximum: 11 }, lesson: { type: "string" } } } }
        }
      } } },
      messages: [
        { role: "system", content: `You are an exceptionally clear Fusion 360 mentor for a beginner FDM maker. Write a build guide for the exact idea, whether it is practical, playful, decorative, a fidget, puzzle, toy, game, or satisfying mechanism. For fun-first projects, pay special attention to the user interaction, feel, motion, repeatability, play value, and how to make the experience satisfying—not just utility. Be specific enough that the user can follow it in Fusion 360: name commands/tools such as Create Sketch, dimensions, constraints, Extrude, Fillet, Shell, Pattern, Mirror, Combine, Joint or Parameters only when appropriate. Explain the sequence, what geometry to draw, what faces/edges to select, what dimensions should be measured or treated as adjustable, and how to check each step. Include 6-9 numbered design steps with concrete actions, not vague advice. For moving or snap-fit parts, explain clearance tests and separate tolerance coupons; don't pretend a universal clearance works. Include realistic FDM print orientation, supports, material considerations and test iterations. Do not invent exact dimensions; give adjustable starting ranges only when useful and label them as starting points. Prefer no glue or extra hardware; state clearly if unavoidable.

MakerWorld research sample is a limited snapshot. Choose up to 3 genuinely relevant examples by source_index, and explain a transferable lesson (geometry, modularity, print-in-place strategy, usability, presentation, or testing) without suggesting copying. Only reference listed sample indices. If none is relevant, return an empty reference_lessons array. Do not fabricate model names or popularity evidence. Return JSON only.` },
        { role: "user", content: `Project: ${title}\nConcept: ${concept}\nInitial steps: ${steps}\nMakerWorld sample:\n${researchContext}\nCreate a practical beginner-level Fusion 360 build guide and cite only relevant sample indices.` }
      ], max_tokens: 4200,
    });
    const raw = response.choices[0]?.message?.content;
    if (!raw) throw new Error("No guide returned.");
    const result = JSON.parse(raw);
    const lessons = Array.isArray(result.reference_lessons) ? result.reference_lessons : [];
    const makerworld_examples = lessons.flatMap((lesson: { source_index?: number; lesson?: string }) => {
      const index = lesson.source_index;
      if (typeof index !== "number" || !Number.isInteger(index) || index < 0 || index >= researchModels.length) return [];
      const model = researchModels[index];
      return [{ title: model.title || "MakerWorld model", url: safeMakerWorldUrl(model.url), likes: model.likes, downloads: model.downloads, prints: model.prints, lesson: typeof lesson.lesson === "string" ? lesson.lesson : "" }];
    });
    delete result.reference_lessons;
    return NextResponse.json({ ...result, makerworld_examples, makerworldResearchUsed: researchModels.length > 0, researchSampleSize: researchModels.length });
  } catch (error) {
    console.error("[api/build-guide] Guide generation failed:", error);
    const detail = error instanceof Error ? error.message.slice(0, 220) : "Unknown server error";
    return NextResponse.json({ error: `Build guide failed: ${detail}` }, { status: 500 });
  }
}
