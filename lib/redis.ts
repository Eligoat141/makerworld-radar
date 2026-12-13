import { Redis } from "@upstash/redis";

// Add UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN
// to Vercel Environment Variables. Never put secret values in this file.
export const redis = Redis.fromEnv();
