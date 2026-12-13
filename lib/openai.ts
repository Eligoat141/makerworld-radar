import OpenAI from "openai";

// OPENAI_API_KEY must be set in Vercel Environment Variables.
export const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});
