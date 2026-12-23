import { prisma } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { getPhotoStorage } from "@/lib/photos/storage";

export const dynamic = "force-dynamic";

function within<T>(work: Promise<T>, ms: number): Promise<T> {
  return Promise.race([work, new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), ms).unref())]);
}

// The response says only ok or unavailable; the log line says which part failed, without any message text.
export async function GET() {
  const headers = { "Cache-Control": "no-store", "Content-Type": "application/json" };
  let stage = "configuration";
  try {
    getEnv();
    stage = "database";
    await within(prisma.$queryRaw`SELECT 1`, 3000);
    stage = "photo storage";
    await within(getPhotoStorage().ping(), 3000);
    return new Response(JSON.stringify({ status: "ok" }), { status: 200, headers });
  } catch (e) {
    console.error(`Health check failed: ${stage} (${e instanceof Error ? e.name : "error"})`);
    return new Response(JSON.stringify({ status: "unavailable" }), { status: 503, headers });
  }
}
