import OpenAI from "openai";

// Create the client only when a request needs it, so production builds do not
// require a local copy of the secret environment variable.
export function getOpenAI() {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY is not configured.");
  return new OpenAI({ apiKey });
}
