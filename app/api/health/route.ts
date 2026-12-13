import { NextResponse } from "next/server";
import { redis } from "@/lib/redis";

export async function GET() {
  try {
    await redis.set("makerworld-radar:health", "ok", { ex: 60 });
    return NextResponse.json({ status: "ok", redis: "connected" });
  } catch {
    return NextResponse.json(
      { status: "error", redis: "unavailable" },
      { status: 503 }
    );
  }
}
