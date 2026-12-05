import { NextRequest, NextResponse } from "next/server";
import { clearSessionCookie, clearTwoFactorChallengeCookie } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/http";

export async function POST(request: NextRequest) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  await clearSessionCookie();
  await clearTwoFactorChallengeCookie();
  return NextResponse.json({ ok: true });
}
