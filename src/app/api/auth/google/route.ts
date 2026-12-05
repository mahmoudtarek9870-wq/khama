import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { isGoogleOAuthEnabled, setOAuthCookie } from "@/lib/auth";
import {
  createPkcePair,
  resolveGoogleCallbackUrl,
  sanitizeReturnTo,
  signOAuthStateToken,
} from "@/lib/oauth-google";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function GET(request: NextRequest) {
  const ip = getClientIp(request);
  const limitCheck = checkRateLimit({
    key: `oauth-google-init:${ip}`,
    limit: 30,
    windowMs: 15 * 60 * 1000,
    message: "تم تجاوز الحد المسموح لمحاولات الدخول مؤقتاً",
  });
  if (limitCheck.response) return limitCheck.response;

  if (!isGoogleOAuthEnabled()) {
    return NextResponse.json(
      { error: "تسجيل الدخول عبر Google غير مُعدّ في الخادم" },
      { status: 503 }
    );
  }

  const clientId = process.env.GOOGLE_CLIENT_ID!.trim();
  const returnTo = sanitizeReturnTo(request.nextUrl.searchParams.get("returnTo"));
  const state = crypto.randomBytes(24).toString("base64url");
  const nonce = crypto.randomBytes(24).toString("base64url");
  const { codeVerifier, codeChallenge } = createPkcePair();

  const signedStateToken = signOAuthStateToken({
    state,
    nonce,
    codeVerifier,
    returnTo,
  });

  await setOAuthCookie(signedStateToken);

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", resolveGoogleCallbackUrl(request));
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("nonce", nonce);
  authUrl.searchParams.set("code_challenge", codeChallenge);
  authUrl.searchParams.set("code_challenge_method", "S256");
  authUrl.searchParams.set("prompt", "select_account");

  return NextResponse.redirect(authUrl.toString(), { status: 302 });
}
