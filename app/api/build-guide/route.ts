import { NextResponse } from "next/server";
import { getOpenAI } from "@/lib/openai";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const title = typeof body.title === "string" ? body.title.trim().slice(0, 180) : "";
    const concept = typeof body.concept === "string" ? body.concept.trim().slice(0, 1000) : "";
    const steps = Array.isArray(body.steps) ? body.steps.slice(0, 6).join("\n") : "";
    if (!title) return NextResponse.json({ error: "Choose an idea first." }, { status: 400 });
    if (!process.env.OPENAI_API_KEY) return NextResponse.json({ error: "AI build guides are not configured yet." }, { status: 503 });
    const response = await getOpenAI().chat.completions.create({
      model: "gpt-4o-mini", temperature: 0.35, response_format: { type: "json_object" },
      messages: [
        { role: "system", content: `You are a patient, practical Fusion 360 mentor helping a hobbyist make FDM 3D prints. Create an actionable beginner-friendly plan. Include: feasibility_note; materials_and_parts array; design_plan array of 5-8 objects with title and detail (concrete Fusion 360 actions and checks); print_plan array of 3-5 objects with title/detail (safe ordinary FDM settings as starting points, not guarantees); test_and_refine array of 3-4 items; likely_challenges array of 2-3 items. Do not assume advanced CAD skills. Do not invent exact dimensions: give suggested starting dimensions only when reasonable and label adjustable. For moving parts explain clearances and test coupons. Prefer no glue/extra hardware; clearly state if needed. Return JSON only.` },
        { role: "user", content: `Idea: ${title}\nConcept: ${concept}\nInitial steps: ${steps}\nMake a specific build guide for this exact idea.` },
      ], max_tokens: 2600,
    });
    const raw = response.choices[0]?.message?.content;
    if (!raw) throw new Error("No guide returned.");
    return NextResponse.json(JSON.parse(raw));
  } catch (error) {
    console.error("[api/build-guide] Guide generation failed:", error);
    const detail = error instanceof Error ? error.message.slice(0, 220) : "Unknown server error";
    return NextResponse.json({ error: `Build guide failed: ${detail}` }, { status: 500 });
  }
}
