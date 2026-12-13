import { NextResponse } from "next/server";
import { getOpenAI } from "@/lib/openai";

const keys = ["usefulness", "audience", "originality", "printability", "effort", "makerworld_fit"] as const;
const rubric = `
You are an independent, skeptical product reviewer for FDM 3D-printable designs. Evaluate the actual described idea, not the user's enthusiasm or sales pitch. Your job is to help the user avoid wasting time on weak projects. Be candid, specific and constructive. Never inflate scores to be encouraging.

Score each dimension from 0 to 10 using these anchors:
- usefulness (overall value): judge practical utility OR entertainment/joy fairly. A fun-first fidget, puzzle, toy, game, desk toy, collectible, or satisfying mechanism can score 8-10 when it delivers a distinctive, compelling experience; do not penalize it for not solving an everyday problem. Practical prints can also score highly when they meaningfully help their intended user.
- audience: 0 no identifiable audience; 5 a plausible niche; 8 a clear community/audience with strong appeal; 10 exceptionally broad appeal supported by evidence. Niche hobby audiences are valid; do not require mass-market utility.
- originality: 0 common object/near-copy; 5 familiar idea with modest twist; 8 distinctive mechanism/system; 10 genuinely unusual and defensible.
- printability: 0 impractical on normal FDM; 5 substantial tolerance/support/strength risks; 8 manageable FDM project; 10 especially robust and print-friendly.
- effort: higher means easier: 0 exceptionally difficult; 5 moderate CAD/testing; 8 manageable hobby build; 10 very simple.
- makerworld_fit: 0 poor fit; 5 some maker interest; 8 strong demo/remix potential; 10 exceptional fit with defensible reason.

Weighted total out of 100 = usefulness 20%, audience 15%, originality 20%, printability 20%, effort 10%, MakerWorld fit 15%. Calculate from the dimensions; do not choose the total independently.
Grade bands: A 90-100 (rare, exceptional); B 80-89 (strong); C 70-79 (promising but meaningful work remains); D 60-69 (weak); F below 60 (poor or underdeveloped). A vague one-sentence idea should not receive a high score because key details are unknown. Common generic objects without a meaningful differentiator usually land 40-65. Do not punish a concept merely because details are missing; identify uncertainty as a risk and lower confidence. Do not invent market research, MakerWorld analytics, sales, or demand. Demand confidence should normally be low unless actual evidence is provided. Explain weaknesses plainly, not diplomatically. Improvements must be concrete and prioritized.
Return only the required JSON. `;

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const idea = typeof body.idea === "string" ? body.idea.trim() : "";
    if (!idea || idea.length > 1600) return NextResponse.json({ error: "Enter an idea under 1,600 characters." }, { status: 400 });
    if (!process.env.OPENAI_API_KEY) return NextResponse.json({ error: "OPENAI_API_KEY is not configured in Vercel." }, { status: 503 });
    const response = await getOpenAI().chat.completions.create({
      model: "gpt-4o-mini", temperature: 0.15,
      response_format: { type: "json_schema", json_schema: { name: "idea_review", strict: true, schema: {
        type: "object", additionalProperties: false,
        required: ["verdict", "dimensions", "strengths", "risks", "improvements", "print_notes", "demand_confidence"],
        properties: {
          verdict: { type: "string" },
          dimensions: { type: "object", additionalProperties: false, required: [...keys],
            properties: Object.fromEntries(keys.map((key) => [key, { type: "number", minimum: 0, maximum: 10 }])) },
          strengths: { type: "array", items: { type: "string" }, minItems: 2, maxItems: 2 },
          risks: { type: "array", items: { type: "string" }, minItems: 2, maxItems: 2 },
          improvements: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 3 },
          print_notes: { type: "string" },
          demand_confidence: { type: "string", enum: ["low", "medium", "high"] }
        }
      } } },
      messages: [{ role: "system", content: rubric }, { role: "user", content: idea }],
      max_tokens: 1800,
    });
    const raw = response.choices[0]?.message?.content;
    if (!raw) throw new Error("No review returned.");
    const result = JSON.parse(raw);
    const d = result.dimensions as Record<string, unknown> | undefined;
    if (!d || keys.some((key) => typeof d[key] !== "number" || !Number.isFinite(d[key]) || Number(d[key]) < 0 || Number(d[key]) > 10)) {
      throw new Error("The AI returned incomplete scoring data. No zero scores were substituted; please try again.");
    }
    const dimensions = Object.fromEntries(keys.map((key) => [key, Number(d[key])])) as Record<string, number>;
    const score = Math.round(dimensions.usefulness * 2 + dimensions.audience * 1.5 +
      dimensions.originality * 2 + dimensions.printability * 2 + dimensions.effort + dimensions.makerworld_fit * 1.5);
    const grade = score >= 90 ? "A" : score >= 80 ? "B" : score >= 70 ? "C" : score >= 60 ? "D" : "F";
    return NextResponse.json({ ...result, score, grade, dimensions });
  } catch (error) {
    console.error("[api/grade] Evaluation failed:", error);
    const detail = error instanceof Error ? error.message.slice(0, 220) : "Unknown server error";
    return NextResponse.json({ error: `Evaluation failed: ${detail}` }, { status: 500 });
  }
}
