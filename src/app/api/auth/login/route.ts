import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  clearSessionCookie,
  clearTwoFactorChallengeCookie,
  DUMMY_PASSWORD_HASH,
  resolveUserVendorAndAccess,
  setSessionCookie,
  setTwoFactorChallengeCookie,
  VENDOR_SUMMARY_SELECT,
  verifyPassword,
} from "@/lib/auth";
import { assertSameOrigin, parseJsonBody } from "@/lib/http";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { loginSchema } from "@/lib/validations";
import { maskEgyptPhone } from "@/lib/phone";
import { recordAuditLog } from "@/lib/audit";

const LOGIN_WINDOW_MS = 15 * 60 * 1000;

const USER_LOGIN_SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  sandboxVendorSlug: true,
  shoppingPreference: true,
  passwordHash: true,
  isActive: true,
  tokenVersion: true,
  mustSetPassword: true,
  twoFactorEnabled: true,
  emailVerifiedAt: true,
  phoneVerifiedAt: true,
  vendor: {
    select: VENDOR_SUMMARY_SELECT,
  },
} as const;

export async function POST(request: NextRequest) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const ip = getClientIp(request);
    const ipLimit = checkRateLimit({
      key: `login-ip:${ip}`,
      limit: 60,
      windowMs: LOGIN_WINDOW_MS,
      message:
        "تم تجاوز الحد المسموح لمحاولات الدخول. يرجى الانتظار والمحاولة لاحقاً",
    });
    if (ipLimit.response) return ipLimit.response;

    const json = await parseJsonBody(request);
    if (json.errorResponse) return json.errorResponse;

    const parsed = loginSchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات الدخول غير صالحة" },
        { status: 400 }
      );
    }

    const { identifierType, identifierValue, password } = parsed.data;
    const acctLimit = checkRateLimit({
      key: `login-acct:${ip}:${identifierType}:${identifierValue}`,
      limit: 10,
      windowMs: LOGIN_WINDOW_MS,
      message:
        "تم تجاوز عدد محاولات تسجيل الدخول لهذا الحساب مؤقتاً. يرجى المحاولة بعد قليل",
    });
    if (acctLimit.response) return acctLimit.response;

    // Independent of X-Forwarded-For so header spoofing cannot reset per-account lockout
    const globalAcctLimit = checkRateLimit({
      key: `login-acct-global:${identifierType}:${identifierValue}`,
      limit: 20,
      windowMs: LOGIN_WINDOW_MS,
      message:
        "تم تجاوز عدد محاولات تسجيل الدخول لهذا الحساب مؤقتاً. يرجى المحاولة بعد قليل",
    });
    if (globalAcctLimit.response) return globalAcctLimit.response;

    let user = null;
    if (identifierType === "email") {
      user = await prisma.user.findUnique({
        where: { email: identifierValue },
        select: USER_LOGIN_SELECT,
      });
    } else {
      const phoneMatches = await prisma.user.findMany({
        where: { phone: identifierValue },
        take: 2,
        select: USER_LOGIN_SELECT,
      });
      // Reject ambiguous legacy duplicates without leaking existence
      if (phoneMatches.length === 1) {
        user = phoneMatches[0]!;
      }
    }

    // Always run scrypt verification to eliminate account-enumeration timing side channels
    const passwordValid = verifyPassword(
      password,
      user?.passwordHash ?? DUMMY_PASSWORD_HASH
    );

    if (!user || !user.isActive || user.mustSetPassword || !passwordValid) {
      if (user?.role === "ADMIN") {
        await recordAuditLog({
          actorId: user.id,
          actorRole: user.role,
          action: "AUTH_ADMIN_LOGIN_FAILED",
          targetType: "User",
          targetId: user.id,
          request,
          metadata: {
            identifierType,
            identifier:
              identifierType === "email"
                ? identifierValue
                : maskEgyptPhone(identifierValue),
            accountInactive: !user.isActive,
            mustSetPassword: user.mustSetPassword,
          },
        });
      }
      return NextResponse.json(
        { error: "البريد الإلكتروني أو رقم الموبايل أو كلمة المرور غير صحيحة" },
        { status: 401 }
      );
    }

    if (!user.emailVerifiedAt) {
      return NextResponse.json(
        {
          error: "يرجى تأكيد بريدك الإلكتروني أولاً لإتمام تسجيل الدخول",
          code: "EMAIL_VERIFICATION_REQUIRED",
          email: user.email,
        },
        { status: 403 }
      );
    }

    if (user.role === "ADMIN" && user.twoFactorEnabled) {
      await clearSessionCookie();
      await setTwoFactorChallengeCookie(user.id, user.tokenVersion);
      await recordAuditLog({
        actorId: user.id,
        actorRole: user.role,
        action: "AUTH_ADMIN_2FA_CHALLENGE",
        targetType: "User",
        targetId: user.id,
        request,
      });
      return NextResponse.json({ requiresTwoFactor: true });
    }

    await clearTwoFactorChallengeCookie();
    await setSessionCookie(user.id, user.tokenVersion);
    const access = await resolveUserVendorAndAccess({
      role: user.role,
      directVendor: user.vendor,
      sandboxVendorSlug: user.sandboxVendorSlug,
    });
    return NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        shoppingPreference: user.shoppingPreference,
        mustSetPassword: user.mustSetPassword,
        twoFactorEnabled: user.twoFactorEnabled,
        emailVerifiedAt: user.emailVerifiedAt.toISOString(),
        phoneVerifiedAt: user.phoneVerifiedAt
          ? user.phoneVerifiedAt.toISOString()
          : null,
        hasVendorAccess: access.hasVendorAccess,
        vendor: access.vendor,
      },
    });
  } catch {
    return NextResponse.json(
      { error: "تعذر تسجيل الدخول حالياً" },
      { status: 500 }
    );
  }
}
