import { NextResponse } from "next/server";
import { openai } from "@/lib/openai";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const idea = typeof body.idea === "string" ? body.idea.trim() : "";

    if (!idea || idea.length > 1200) {
      return NextResponse.json({ error: "Enter an idea under 1,200 characters." }, { status: 400 });
    }

    if (!process.env.OPENAI_API_KEY) {
      return NextResponse.json({ error: "OPENAI_API_KEY is not configured in Vercel yet." }, { status: 503 });
    }

    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content: "You are a practical advisor for a student designing FDM 3D-printable products. Give concise, constructive feedback. Consider usefulness, printability, likely audience, and ways to make the idea distinctive. Do not claim to have MakerWorld sales or trend data. End with one concrete improvement."
        },
        { role: "user", content: idea }
      ],
      max_tokens: 220
    });

    return NextResponse.json({
      feedback: response.choices[0]?.message?.content ?? "I couldn't generate feedback this time."
    });
  } catch {
    return NextResponse.json({ error: "The AI grader could not complete the request." }, { status: 500 });
  }
}
