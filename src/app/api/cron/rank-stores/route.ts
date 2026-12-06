import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { computeAndPersistAllStoreRankings } from "@/lib/ranking/OfflineRankingService";

function timingSafeBearerMatch(
  authorizationHeader: string | null,
  secret: string
): boolean {
  if (!authorizationHeader || !secret) return false;
  const expected = `Bearer ${secret}`;
  const aDigest = crypto
    .createHash("sha256")
    .update(authorizationHeader)
    .digest();
  const bDigest = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(aDigest, bDigest);
}

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET?.trim() ?? "";
  if (!cronSecret) {
    return NextResponse.json(
      { error: "CRON_SECRET is not configured" },
      { status: 503, headers: { "Cache-Control": "private, no-store" } }
    );
  }

  const authHeader = request.headers.get("authorization");
  if (!timingSafeBearerMatch(authHeader, cronSecret)) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "private, no-store" } }
    );
  }

  try {
    const results = await computeAndPersistAllStoreRankings(prisma);
    return NextResponse.json(
      {
        ok: true,
        updatedCount: results.length,
        rankedAt: results.length > 0 ? new Date().toISOString() : null,
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (err) {
    console.error(
      "[cron:rank-stores] Failed to compute store rankings:",
      err instanceof Error ? err.message : "unknown"
    );
    return NextResponse.json(
      { error: "Failed to recompute store rankings" },
      { status: 500, headers: { "Cache-Control": "private, no-store" } }
    );
  }
}
