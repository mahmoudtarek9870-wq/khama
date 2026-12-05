import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { getSessionSecret, hashPassword } from "@/lib/auth";
import { resolveAppBaseUrl } from "@/lib/mailer";
import { recordAuditLog } from "@/lib/audit";

export const OAUTH_STATE_COOKIE_NAME = "khama_oauth_state";

export interface OAuthStatePayload {
  state: string;
  nonce: string;
  codeVerifier: string;
  returnTo: string;
  exp: number;
  typ: "oauth_state";
}

/**
 * Prevents Open Redirect by rejecting protocol-relative URLs, external origins,
 * backslashes, and control characters. Defaults safely to "/".
 */
export function sanitizeReturnTo(raw: string | null | undefined): string {
  if (!raw || typeof raw !== "string") return "/";
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    trimmed.includes("://") ||
    /[\u0000-\u001F\u007F]/.test(trimmed)
  ) {
    return "/";
  }
  return trimmed;
}

export function createPkcePair(): {
  codeVerifier: string;
  codeChallenge: string;
} {
  const codeVerifier = crypto.randomBytes(32).toString("base64url");
  const codeChallenge = crypto
    .createHash("sha256")
    .update(codeVerifier)
    .digest("base64url");
  return { codeVerifier, codeChallenge };
}

export function signOAuthStateToken(params: {
  state: string;
  nonce: string;
  codeVerifier: string;
  returnTo: string;
}): string {
  const secret = getSessionSecret();
  const payload: OAuthStatePayload = {
    state: params.state,
    nonce: params.nonce,
    codeVerifier: params.codeVerifier,
    returnTo: sanitizeReturnTo(params.returnTo),
    exp: Date.now() + 10 * 60 * 1000, // 10 minutes
    typ: "oauth_state",
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf-8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", secret)
    .update(`oauth:${encoded}`)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyOAuthStateToken(token: string): OAuthStatePayload | null {
  try {
    const secret = getSessionSecret();
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    if (!encoded || !sig) return null;

    const expectedSig = crypto
      .createHmac("sha256", secret)
      .update(`oauth:${encoded}`)
      .digest("base64url");

    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length) return null;
    if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf-8")
    ) as OAuthStatePayload;

    if (
      parsed.typ !== "oauth_state" ||
      !parsed.state ||
      !parsed.nonce ||
      !parsed.codeVerifier ||
      typeof parsed.exp !== "number" ||
      parsed.exp < Date.now()
    ) {
      return null;
    }

    return {
      ...parsed,
      returnTo: sanitizeReturnTo(parsed.returnTo),
    };
  } catch {
    return null;
  }
}

export function resolveGoogleCallbackUrl(request: Request): string {
  return `${resolveAppBaseUrl(request)}/api/auth/google/callback`;
}

export function decodeJwtPayloadUnsafe<T>(jwt: string): T | null {
  try {
    const parts = jwt.split(".");
    if (parts.length !== 3 || !parts[1]) return null;
    return JSON.parse(
      Buffer.from(parts[1], "base64url").toString("utf-8")
    ) as T;
  } catch {
    return null;
  }
}

export interface VerifiedGoogleProfile {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string;
}

export type GoogleLoginResolution =
  | {
      outcome: "SESSION";
      user: { id: string; tokenVersion: number; role: string };
      isNewUser: boolean;
    }
  | {
      outcome: "TWO_FACTOR_CHALLENGE";
      user: { id: string; tokenVersion: number; role: string };
    }
  | {
      outcome: "ERROR";
      errorCode:
        | "email_unverified"
        | "account_disabled"
        | "admin_password_required"
        | "google_account_mismatch";
    };

export async function resolveGoogleUserLogin(
  profile: VerifiedGoogleProfile,
  request?: Request
): Promise<GoogleLoginResolution> {
  if (!profile.emailVerified || !profile.email || !profile.sub) {
    return { outcome: "ERROR", errorCode: "email_unverified" };
  }

  const normalizedEmail = profile.email.trim().toLowerCase();

  const existingByGoogleId = await prisma.user.findUnique({
    where: { googleId: profile.sub },
    select: {
      id: true,
      email: true,
      role: true,
      isActive: true,
      tokenVersion: true,
      googleId: true,
      twoFactorEnabled: true,
    },
  });

  const existingUser =
    existingByGoogleId ??
    (await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: {
        id: true,
        email: true,
        role: true,
        isActive: true,
        tokenVersion: true,
        googleId: true,
        twoFactorEnabled: true,
      },
    }));

  if (existingUser) {
    if (!existingUser.isActive) {
      return { outcome: "ERROR", errorCode: "account_disabled" };
    }

    if (existingUser.googleId && existingUser.googleId !== profile.sub) {
      return { outcome: "ERROR", errorCode: "google_account_mismatch" };
    }

    if (existingUser.role === "ADMIN") {
      if (!existingUser.twoFactorEnabled) {
        await recordAuditLog({
          actorId: existingUser.id,
          actorRole: existingUser.role,
          action: "AUTH_ADMIN_OAUTH_BLOCKED",
          targetType: "User",
          targetId: existingUser.id,
          request,
          metadata: { reason: "2fa_not_enabled" },
        });
        return { outcome: "ERROR", errorCode: "admin_password_required" };
      }

      if (!existingUser.googleId) {
        await prisma.user.update({
          where: { id: existingUser.id },
          data: { googleId: profile.sub },
        });
      }

      await recordAuditLog({
        actorId: existingUser.id,
        actorRole: existingUser.role,
        action: "AUTH_ADMIN_2FA_CHALLENGE",
        targetType: "User",
        targetId: existingUser.id,
        request,
        metadata: { via: "google_oauth" },
      });

      return {
        outcome: "TWO_FACTOR_CHALLENGE",
        user: {
          id: existingUser.id,
          tokenVersion: existingUser.tokenVersion,
          role: existingUser.role,
        },
      };
    }

    if (!existingUser.googleId) {
      await prisma.user.update({
        where: { id: existingUser.id },
        data: {
          googleId: profile.sub,
          mustSetPassword: false,
          emailVerifiedAt: new Date(),
        },
      });
    } else {
      await prisma.user.updateMany({
        where: { id: existingUser.id, emailVerifiedAt: null },
        data: { emailVerifiedAt: new Date() },
      });
    }

    await recordAuditLog({
      actorId: existingUser.id,
      actorRole: existingUser.role,
      action: "AUTH_GOOGLE_LOGIN",
      targetType: "User",
      targetId: existingUser.id,
      request,
    });

    return {
      outcome: "SESSION",
      user: {
        id: existingUser.id,
        tokenVersion: existingUser.tokenVersion,
        role: existingUser.role,
      },
      isNewUser: false,
    };
  }

  const created = await prisma.user.create({
    data: {
      name: profile.name?.trim() || normalizedEmail.split("@")[0] || "عميل مرسال",
      email: normalizedEmail,
      phone: "",
      passwordHash: hashPassword(crypto.randomBytes(24).toString("hex")),
      role: "CUSTOMER",
      googleId: profile.sub,
      emailVerifiedAt: new Date(),
      mustSetPassword: false,
    },
    select: {
      id: true,
      tokenVersion: true,
      role: true,
    },
  });

  await recordAuditLog({
    actorId: created.id,
    actorRole: created.role,
    action: "AUTH_GOOGLE_REGISTER",
    targetType: "User",
    targetId: created.id,
    request,
  });

  return {
    outcome: "SESSION",
    user: created,
    isNewUser: true,
  };
}
