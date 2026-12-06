import crypto from "node:crypto";
import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import type { UserRole, VendorStatus } from "@prisma/client";
import {
  normalizeGenderPreference,
  type GenderPreference,
} from "@/lib/gender";

const SESSION_COOKIE_NAME = "khama_session";
const DEV_FALLBACK_SECRET =
  "khama-dev-session-secret-egyptian-fashion-2026";
const KNOWN_WEAK_SECRETS = new Set([
  "",
  DEV_FALLBACK_SECRET,
  "replace-with-a-long-random-secret",
  "secret",
  "dev-secret",
  "changeme",
]);

export function getSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim() ?? "";
  const isProd = process.env.NODE_ENV === "production";

  if (
    !configured ||
    KNOWN_WEAK_SECRETS.has(configured) ||
    (isProd && configured.length < 24)
  ) {
    if (isProd) {
      throw new Error(
        "CRITICAL SECURITY ERROR: SESSION_SECRET must be set to a strong random value (>= 24 chars) in production."
      );
    }
    return DEV_FALLBACK_SECRET;
  }

  return configured;
}

export function isRequireAdmin2faEnabled(): boolean {
  return process.env.REQUIRE_ADMIN_2FA === "true";
}

export function isPhoneVerificationRequiredForCod(): boolean {
  const raw = process.env.REQUIRE_PHONE_VERIFICATION_FOR_COD?.trim().toLowerCase();
  if (raw === "true") return true;
  if (raw === "false") return false;
  return process.env.NODE_ENV === "production";
}

export function isGoogleOAuthEnabled(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
}

export function isDemoSwitchEnabled(): boolean {
  return (
    process.env.NODE_ENV !== "production" ||
    process.env.ENABLE_DEMO_SWITCH === "true"
  );
}

async function shouldUseSecureCookie(): Promise<boolean> {
  if (process.env.FORCE_SECURE_COOKIES === "true") return true;
  if (process.env.NODE_ENV !== "production") return false;

  try {
    const h = await headers();
    const proto =
      h.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase() ?? "";
    if (proto === "https") return true;

    const host = (h.get("x-forwarded-host") || h.get("host") || "").toLowerCase();
    const isLocalHttpHost =
      host === "localhost" ||
      host.startsWith("localhost:") ||
      host === "127.0.0.1" ||
      host.startsWith("127.0.0.1:");

    // Enforce Secure cookies on all non-localhost production deployments
    // while allowing local `next start` HTTP verification on localhost.
    return !isLocalHttpHost;
  } catch {
    return true;
  }
}

export const DUMMY_PASSWORD_HASH =
  "f3b8c9d4e1a27b60c5d8e9f012345678:" +
  "8a4c2e1f9b7d6a5c3e0f1d2b4c6a8e9f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d" +
  "6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f";

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, "hex");
    const derived = crypto.scryptSync(password, salt, 64);
    if (keyBuf.length !== derived.length) return false;
    return crypto.timingSafeEqual(keyBuf, derived);
  } catch {
    return false;
  }
}

interface SessionPayload {
  userId: string;
  tv: number;
  exp: number;
  typ?: "session";
}

interface TwoFactorChallengePayload {
  userId: string;
  tv: number;
  exp: number;
  typ: "2fa_challenge";
}

const TWO_FACTOR_COOKIE_NAME = "khama_2fa_pending";

export function hashOpaqueToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function hashPhoneOtpCode(normalizedPhone: string, rawCode: string): string {
  const secret = getSessionSecret();
  return crypto
    .createHmac("sha256", secret)
    .update(`otp:${normalizedPhone}:${rawCode}`)
    .digest("hex");
}

export function verifyPhoneOtpHash(
  normalizedPhone: string,
  submittedCode: string,
  storedHash: string
): boolean {
  const candidate = hashPhoneOtpCode(normalizedPhone, submittedCode);
  const a = Buffer.from(candidate);
  const b = Buffer.from(storedHash);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function hashEmailOtpCode(normalizedEmail: string, rawCode: string): string {
  const secret = getSessionSecret();
  return crypto
    .createHmac("sha256", secret)
    .update(`otp-email:${normalizedEmail.toLowerCase()}:${rawCode}`)
    .digest("hex");
}

export function verifyEmailOtpHash(
  normalizedEmail: string,
  submittedCode: string,
  storedHash: string
): boolean {
  const candidate = hashEmailOtpCode(normalizedEmail, submittedCode);
  const a = Buffer.from(candidate);
  const b = Buffer.from(storedHash);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function generateOpaqueAuthToken(): {
  rawToken: string;
  tokenHash: string;
} {
  const rawToken = crypto.randomBytes(32).toString("base64url");
  return { rawToken, tokenHash: hashOpaqueToken(rawToken) };
}

export function signSessionToken(userId: string, tokenVersion = 0): string {
  const secret = getSessionSecret();
  const payload: SessionPayload = {
    userId,
    tv: tokenVersion,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 14, // 14 days
    typ: "session",
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf-8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", secret)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  try {
    const secret = getSessionSecret();
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    if (!encoded || !sig) return null;

    const expectedSig = crypto
      .createHmac("sha256", secret)
      .update(encoded)
      .digest("base64url");

    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length) return null;
    if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf-8")
    ) as SessionPayload & { typ?: string };

    if (
      !payload.userId ||
      (payload.typ !== undefined && payload.typ !== "session") ||
      typeof payload.tv !== "number" ||
      !Number.isInteger(payload.tv) ||
      payload.tv < 0 ||
      typeof payload.exp !== "number" ||
      payload.exp < Date.now()
    ) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function signTwoFactorChallenge(userId: string, tokenVersion = 0): string {
  const secret = getSessionSecret();
  const payload: TwoFactorChallengePayload = {
    userId,
    tv: tokenVersion,
    exp: Date.now() + 1000 * 60 * 5, // 5 minutes
    typ: "2fa_challenge",
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf-8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", secret)
    .update(`2fa:${encoded}`)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyTwoFactorChallenge(
  token: string
): TwoFactorChallengePayload | null {
  try {
    const secret = getSessionSecret();
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    if (!encoded || !sig) return null;

    const expectedSig = crypto
      .createHmac("sha256", secret)
      .update(`2fa:${encoded}`)
      .digest("base64url");

    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length) return null;
    if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf-8")
    ) as TwoFactorChallengePayload;

    if (
      !payload.userId ||
      payload.typ !== "2fa_challenge" ||
      typeof payload.tv !== "number" ||
      !Number.isInteger(payload.tv) ||
      payload.tv < 0 ||
      typeof payload.exp !== "number" ||
      payload.exp < Date.now()
    ) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export async function setTwoFactorChallengeCookie(
  userId: string,
  tokenVersion = 0
) {
  const cookieStore = await cookies();
  const token = signTwoFactorChallenge(userId, tokenVersion);
  const secure = await shouldUseSecureCookie();
  cookieStore.set(TWO_FACTOR_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: 60 * 5,
  });
}

export async function getTwoFactorChallengeFromCookie(): Promise<TwoFactorChallengePayload | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(TWO_FACTOR_COOKIE_NAME)?.value;
    if (!token) return null;
    return verifyTwoFactorChallenge(token);
  } catch {
    return null;
  }
}

export async function clearTwoFactorChallengeCookie() {
  const cookieStore = await cookies();
  const secure = await shouldUseSecureCookie();
  cookieStore.set(TWO_FACTOR_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: 0,
  });
}

export const VENDOR_SUMMARY_SELECT = {
  id: true,
  storeName: true,
  storeNameEn: true,
  slug: true,
  status: true,
  isVerified: true,
  commissionRate: true,
  freeShippingThreshold: true,
} as const;

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  hasVendorAccess: boolean;
  shoppingPreference: GenderPreference;
  mustSetPassword: boolean;
  twoFactorEnabled: boolean;
  emailVerifiedAt: string | null;
  phoneVerifiedAt: string | null;
  vendor: {
    id: string;
    storeName: string;
    storeNameEn: string | null;
    slug: string;
    status: VendorStatus;
    isVerified: boolean;
    commissionRate: number;
    freeShippingThreshold: number | null;
  } | null;
}

export async function resolveUserVendorAndAccess(params: {
  role: UserRole;
  directVendor: SessionUser["vendor"];
  sandboxVendorSlug: string | null | undefined;
}): Promise<{
  vendor: SessionUser["vendor"];
  hasVendorAccess: boolean;
}> {
  if (params.directVendor) {
    return {
      vendor: params.directVendor,
      hasVendorAccess: params.role === "VENDOR",
    };
  }
  if (params.role === "ADMIN" && params.sandboxVendorSlug) {
    const sandboxVendor = await prisma.vendor.findUnique({
      where: { slug: params.sandboxVendorSlug },
      select: VENDOR_SUMMARY_SELECT,
    });
    if (sandboxVendor) {
      return {
        vendor: sandboxVendor,
        hasVendorAccess: true,
      };
    }
  }
  return {
    vendor: null,
    hasVendorAccess: false,
  };
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!token) return null;

    const payload = verifySessionToken(token);
    if (!payload) {
      try {
        await clearSessionCookie();
      } catch {
        // Read-only RSC context ignores cookie cleanup cleanly
      }
      return null;
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        sandboxVendorSlug: true,
        isActive: true,
        shoppingPreference: true,
        tokenVersion: true,
        mustSetPassword: true,
        twoFactorEnabled: true,
        emailVerifiedAt: true,
        phoneVerifiedAt: true,
        vendor: {
          select: VENDOR_SUMMARY_SELECT,
        },
      },
    });

    if (!user || !user.isActive || user.tokenVersion !== payload.tv) {
      try {
        await clearSessionCookie();
      } catch {
        // Read-only RSC context ignores cookie cleanup cleanly
      }
      return null;
    }

    const resolved = await resolveUserVendorAndAccess({
      role: user.role,
      directVendor: user.vendor,
      sandboxVendorSlug: user.sandboxVendorSlug,
    });

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      hasVendorAccess: resolved.hasVendorAccess,
      shoppingPreference: normalizeGenderPreference(user.shoppingPreference),
      mustSetPassword: user.mustSetPassword,
      twoFactorEnabled: user.twoFactorEnabled,
      emailVerifiedAt: user.emailVerifiedAt
        ? user.emailVerifiedAt.toISOString()
        : null,
      phoneVerifiedAt: user.phoneVerifiedAt
        ? user.phoneVerifiedAt.toISOString()
        : null,
      vendor: resolved.vendor,
    };
  } catch {
    return null;
  }
}

export async function setOAuthCookie(value: string) {
  const cookieStore = await cookies();
  const secure = await shouldUseSecureCookie();
  cookieStore.set("khama_oauth_state", value, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: 60 * 10,
  });
}

export async function clearOAuthCookie() {
  const cookieStore = await cookies();
  const secure = await shouldUseSecureCookie();
  cookieStore.set("khama_oauth_state", "", {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: 0,
  });
}

export async function setSessionCookie(userId: string, tokenVersion = 0) {
  const cookieStore = await cookies();
  const token = signSessionToken(userId, tokenVersion);
  const secure = await shouldUseSecureCookie();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  const secure = await shouldUseSecureCookie();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: 0,
  });
}

export type AuthGuardResult =
  | { user: SessionUser; errorResponse?: never }
  | { user?: never; errorResponse: NextResponse };

export async function requireAuthenticatedUser(
  unauthenticatedMessage = "يرجى تسجيل الدخول للمتابعة"
): Promise<AuthGuardResult> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      errorResponse: NextResponse.json(
        { error: unauthenticatedMessage },
        { status: 401 }
      ),
    };
  }
  return { user };
}

export async function requireRole(
  allowedRoles: UserRole[],
  forbiddenMessage = "غير مصرح لك بالوصول إلى هذا المورد"
): Promise<AuthGuardResult> {
  const auth = await requireAuthenticatedUser();
  if (!auth.user) return auth;
  if (!allowedRoles.includes(auth.user.role)) {
    return {
      errorResponse: NextResponse.json(
        { error: forbiddenMessage },
        { status: 403 }
      ),
    };
  }
  return auth;
}

export async function requireVendorSession(options?: {
  requireApproved?: boolean;
}) {
  const roleCheck = await requireRole(
    ["VENDOR", "ADMIN"],
    "هذه العملية متاحة لحسابات التجار فقط"
  );
  if (!roleCheck.user) return roleCheck;

  if (roleCheck.user.role !== "VENDOR" && !roleCheck.user.hasVendorAccess) {
    return {
      errorResponse: NextResponse.json(
        { error: "هذه العملية متاحة لحسابات التجار فقط" },
        { status: 403 }
      ),
    };
  }

  if (!roleCheck.user.vendor) {
    return {
      errorResponse: NextResponse.json(
        { error: "لا يوجد متجر مرتبط بهذا الحساب" },
        { status: 403 }
      ),
    };
  }

  if (
    options?.requireApproved &&
    roleCheck.user.vendor.status !== "APPROVED"
  ) {
    return {
      errorResponse: NextResponse.json(
        { error: "حساب البراند لم يتم تفعيله بعد" },
        { status: 403 }
      ),
    };
  }

  return {
    user: roleCheck.user,
    vendor: roleCheck.user.vendor,
  };
}

export async function requireAdminSession(options?: {
  allowPending2faSetup?: boolean;
}): Promise<AuthGuardResult> {
  const auth = await requireRole(["ADMIN"], "هذه العملية مخصصة للإدارة العليا فقط");
  if (!auth.user) return auth;

  if (
    !options?.allowPending2faSetup &&
    isRequireAdmin2faEnabled() &&
    !auth.user.twoFactorEnabled
  ) {
    return {
      errorResponse: NextResponse.json(
        {
          error: "يجب تفعيل المصادقة الثنائية (2FA) لحساب الإدارة أولاً",
          code: "ADMIN_2FA_SETUP_REQUIRED",
        },
        { status: 403 }
      ),
    };
  }

  return auth;
}
