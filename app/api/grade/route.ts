import { NextResponse } from "next/server";
import { getOpenAI } from "@/lib/openai";

const rubric = `
You are a demanding but constructive product reviewer for MakerWorld-style FDM 3D-printable designs.
Judge the IDEA as a real project, not as a pitch. Never inflate scores to be encouraging.
Score each dimension from 0 to 10:
- usefulness: clear problem and practical value
- audience: identifiable group of people likely to want it
- originality: meaningful differentiation, not merely a common object renamed
- printability: realistic FDM geometry, tolerances, supports, assembly and material use
- effort: reasonable complexity for a hobbyist maker (higher score = easier)
- MakerWorld fit: likely to interest the 3D-printing community and make a compelling model page/video
Calculate overall as a weighted score out of 100: usefulness 20%, audience 15%, originality 20%, printability 20%, effort 10%, MakerWorld fit 15%.
Grade bands: A 90-100 exceptional; B 80-89 strong; C 70-79 promising but needs work; D 60-69 weak; F below 60. Scores must be evidence-based. Common generic objects with no differentiator should usually score 45-65. Do not claim access to MakerWorld analytics or sales.
Return ONLY valid JSON with: score (integer 0-100), grade (A/B/C/D/F), verdict (one sentence), dimensions (object with the six named numeric dimensions), strengths (array of 2 strings), risks (array of 2 strings), improvements (array of 3 concrete actions), print_notes (string), demand_confidence ("low"|"medium"|"high"). High demand confidence requires evidence; normally use low or medium.
`;

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const idea = typeof body.idea === "string" ? body.idea.trim() : "";
    if (!idea || idea.length > 1600) return NextResponse.json({ error: "Enter an idea under 1,600 characters." }, { status: 400 });
    if (!process.env.OPENAI_API_KEY) return NextResponse.json({ error: "OPENAI_API_KEY is not configured in Vercel." }, { status: 503 });
    const response = await getOpenAI().chat.completions.create({
      model: "gpt-4o-mini",
      temperature: 0.25,
      response_format: { type: "json_object" },
      messages: [{ role: "system", content: rubric }, { role: "user", content: idea }],
      max_tokens: 1800,
    });
    const raw = response.choices[0]?.message?.content;
    if (!raw) throw new Error("No review returned.");
    const result = JSON.parse(raw);
    const d = result.dimensions || {};
    const clamp = (value: unknown) => Math.max(0, Math.min(10, Number(value) || 0));
    const dimensions = {
      usefulness: clamp(d.usefulness),
      audience: clamp(d.audience),
      originality: clamp(d.originality),
      printability: clamp(d.printability),
      effort: clamp(d.effort),
      makerworld_fit: clamp(d.makerworld_fit),
    };
    const score = Math.round(
      dimensions.usefulness * 2 +
      dimensions.audience * 1.5 +
      dimensions.originality * 2 +
      dimensions.printability * 2 +
      dimensions.effort * 1 +
      dimensions.makerworld_fit * 1.5
    );
    const grade = score >= 90 ? "A" : score >= 80 ? "B" : score >= 70 ? "C" : score >= 60 ? "D" : "F";
    return NextResponse.json({ ...result, score, grade, dimensions });
  } catch (error) {
    console.error("[api/grade] Evaluation failed:", error);
    const detail = error instanceof Error ? error.message.slice(0, 220) : "Unknown server error";
    return NextResponse.json({ error: `Evaluation failed: ${detail}` }, { status: 500 });
  }
}
