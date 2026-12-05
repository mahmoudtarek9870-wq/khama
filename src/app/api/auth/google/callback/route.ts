import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  clearOAuthCookie,
  clearTwoFactorChallengeCookie,
  isGoogleOAuthEnabled,
  setSessionCookie,
  setTwoFactorChallengeCookie,
} from "@/lib/auth";
import { resolveAppBaseUrl } from "@/lib/mailer";
import {
  decodeJwtPayloadUnsafe,
  OAUTH_STATE_COOKIE_NAME,
  resolveGoogleCallbackUrl,
  resolveGoogleUserLogin,
  sanitizeReturnTo,
  verifyOAuthStateToken,
} from "@/lib/oauth-google";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

interface GoogleTokenResponse {
  access_token?: string;
  id_token?: string;
  error?: string;
}

interface GoogleIdClaims {
  sub?: string;
  aud?: string;
  nonce?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
}

function redirectToAuthError(request: NextRequest, errorCode: string) {
  const baseUrl = resolveAppBaseUrl(request);
  return NextResponse.redirect(
    `${baseUrl}/auth?oauth_error=${encodeURIComponent(errorCode)}`,
    { status: 302 }
  );
}

export async function GET(request: NextRequest) {
  const ip = getClientIp(request);
  const limitCheck = checkRateLimit({
    key: `oauth-google-cb:${ip}`,
    limit: 30,
    windowMs: 15 * 60 * 1000,
    message: "تم تجاوز الحد المسموح لمحاولات Google OAuth مؤقتاً",
  });
  if (limitCheck.response) return limitCheck.response;

  const fail = async (code: string) => {
    await clearOAuthCookie();
    return redirectToAuthError(request, code);
  };

  if (!isGoogleOAuthEnabled()) {
    return fail("oauth_not_configured");
  }

  const code = request.nextUrl.searchParams.get("code")?.trim();
  const stateParam = request.nextUrl.searchParams.get("state")?.trim();
  const providerError = request.nextUrl.searchParams.get("error");
  if (providerError || !code || !stateParam) {
    return fail("oauth_cancelled");
  }

  const cookieStore = await cookies();
  const rawStateCookie = cookieStore.get(OAUTH_STATE_COOKIE_NAME)?.value;
  if (!rawStateCookie) {
    return fail("invalid_state");
  }

  const statePayload = verifyOAuthStateToken(rawStateCookie);
  if (!statePayload) {
    return fail("invalid_state");
  }

  const paramBuf = Buffer.from(stateParam);
  const expectedBuf = Buffer.from(statePayload.state);
  if (
    paramBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(paramBuf, expectedBuf)
  ) {
    return fail("invalid_state");
  }

  await clearOAuthCookie();

  const clientId = process.env.GOOGLE_CLIENT_ID!.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET!.trim();

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: resolveGoogleCallbackUrl(request),
        grant_type: "authorization_code",
        code_verifier: statePayload.codeVerifier,
      }).toString(),
    });

    if (!tokenRes.ok) {
      return fail("token_exchange_failed");
    }

    const tokenJson = (await tokenRes.json()) as GoogleTokenResponse;
    if (!tokenJson.access_token || !tokenJson.id_token) {
      return fail("token_exchange_failed");
    }

    // Verify nonce & audience bound in Google id_token + verify live userinfo claim directly with Google
    const idClaims = decodeJwtPayloadUnsafe<GoogleIdClaims>(tokenJson.id_token);
    if (
      !idClaims ||
      idClaims.aud !== clientId ||
      !idClaims.nonce ||
      idClaims.nonce !== statePayload.nonce
    ) {
      return fail("invalid_id_token");
    }

    const userinfoRes = await fetch(
      "https://openidconnect.googleapis.com/v1/userinfo",
      {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      }
    );
    if (!userinfoRes.ok) {
      return fail("userinfo_failed");
    }
    const userinfo = (await userinfoRes.json()) as GoogleIdClaims;

    if (
      !userinfo.sub ||
      userinfo.sub !== idClaims.sub ||
      !userinfo.email ||
      userinfo.email_verified !== true
    ) {
      return fail("email_unverified");
    }

    const resolution = await resolveGoogleUserLogin(
      {
        sub: userinfo.sub,
        email: userinfo.email,
        emailVerified: Boolean(userinfo.email_verified),
        name: userinfo.name ?? "",
      },
      request
    );

    const baseUrl = resolveAppBaseUrl(request);

    if (resolution.outcome === "ERROR") {
      return redirectToAuthError(request, resolution.errorCode);
    }

    if (resolution.outcome === "TWO_FACTOR_CHALLENGE") {
      await setTwoFactorChallengeCookie(
        resolution.user.id,
        resolution.user.tokenVersion
      );
      return NextResponse.redirect(`${baseUrl}/auth?twoFactor=1`, {
        status: 302,
      });
    }

    await clearTwoFactorChallengeCookie();
    await setSessionCookie(resolution.user.id, resolution.user.tokenVersion);
    const safeDestination = sanitizeReturnTo(statePayload.returnTo);
    return NextResponse.redirect(`${baseUrl}${safeDestination}`, {
      status: 302,
    });
  } catch {
    return fail("oauth_unexpected_error");
  }
}
