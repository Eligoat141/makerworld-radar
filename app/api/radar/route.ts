import { NextResponse } from "next/server";
import { redis } from "@/lib/redis";

type MakerWorldModel = {
  id?: string | number;
  title?: string;
  url?: string;
  cover?: string;
  likes?: number;
  downloads?: number;
  prints?: number;
  collections?: number;
  comments?: number;
  boosts?: number;
  created_at?: string;
  creator?: { name?: string; handle?: string };
};

const CACHE_KEY = "makerworld:radar:trending:v1";
const CACHE_SECONDS = 600;

export async function GET() {
  const apiKey = process.env.MAKERWORLD_DATA_API_KEY;
  if (!apiKey) {
    return NextResponse.json({
      connected: false,
      error: "MakerWorld data provider is not connected yet. Add MAKERWORLD_DATA_API_KEY in Vercel when you are ready.",
      models: [],
    }, { status: 503 });
  }

  try {
    const cached = await redis.get<{ models: MakerWorldModel[]; fetchedAt: string }>(CACHE_KEY);
    if (cached) {
      return NextResponse.json({ connected: true, cached: true, ...cached });
    }

    const url = new URL("https://api.api.sh/makerworld/v1/feed");
    url.searchParams.set("feed", "trending");
    url.searchParams.set("limit", "30");

    const response = await fetch(url, {
      headers: { "x-api-key": apiKey },
      next: { revalidate: 0 },
      signal: AbortSignal.timeout(20000),
    });

    if (!response.ok) {
      return NextResponse.json({
        connected: false,
        error: response.status === 401 || response.status === 403
          ? "The MakerWorld data provider rejected the key. Check the Vercel environment variable."
          : `The MakerWorld data provider returned status ${response.status}. Try again later.`,
        models: [],
      }, { status: 502 });
    }

    const data = await response.json();
    const models: MakerWorldModel[] = Array.isArray(data.models) ? data.models : [];
    const result = { models, fetchedAt: new Date().toISOString() };
    await redis.set(CACHE_KEY, result, { ex: CACHE_SECONDS });

    return NextResponse.json({ connected: true, cached: false, ...result });
  } catch {
    return NextResponse.json({
      connected: false,
      error: "Could not reach the MakerWorld data provider. Please try again shortly.",
      models: [],
    }, { status: 502 });
  }
}
