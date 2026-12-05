import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  clearSessionCookie,
  clearTwoFactorChallengeCookie,
  DUMMY_PASSWORD_HASH,
  setSessionCookie,
  setTwoFactorChallengeCookie,
  verifyPassword,
} from "@/lib/auth";
import { assertSameOrigin, parseJsonBody } from "@/lib/http";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { loginSchema } from "@/lib/validations";
import { recordAuditLog } from "@/lib/audit";

const LOGIN_WINDOW_MS = 15 * 60 * 1000;

export async function POST(request: NextRequest) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const ip = getClientIp(request);
    const ipLimit = checkRateLimit({
      key: `login-ip:${ip}`,
      limit: 60,
      windowMs: LOGIN_WINDOW_MS,
      message: "تم تجاوز الحد المسموح لمحاولات الدخول. يرجى الانتظار والمحاولة لاحقاً",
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

    const email = parsed.data.email.toLowerCase();
    const acctLimit = checkRateLimit({
      key: `login-acct:${ip}:${email}`,
      limit: 10,
      windowMs: LOGIN_WINDOW_MS,
      message:
        "تم تجاوز عدد محاولات تسجيل الدخول لهذا الحساب مؤقتاً. يرجى المحاولة بعد قليل",
    });
    if (acctLimit.response) return acctLimit.response;

    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        passwordHash: true,
        isActive: true,
        tokenVersion: true,
        mustSetPassword: true,
        twoFactorEnabled: true,
        phoneVerifiedAt: true,
        vendor: {
          select: {
            id: true,
            storeName: true,
            storeNameEn: true,
            slug: true,
            status: true,
            isVerified: true,
            commissionRate: true,
            freeShippingThreshold: true,
          },
        },
      },
    });

    // Always run scrypt verification to eliminate email-enumeration timing side channels
    const passwordValid = verifyPassword(
      parsed.data.password,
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
            email,
            accountInactive: !user.isActive,
            mustSetPassword: user.mustSetPassword,
          },
        });
      }
      return NextResponse.json(
        { error: "البريد الإلكتروني أو كلمة المرور غير صحيحة" },
        { status: 401 }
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
    return NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        mustSetPassword: user.mustSetPassword,
        twoFactorEnabled: user.twoFactorEnabled,
        phoneVerifiedAt: user.phoneVerifiedAt
          ? user.phoneVerifiedAt.toISOString()
          : null,
        vendor: user.vendor,
      },
    });
  } catch {
    return NextResponse.json(
      { error: "تعذر تسجيل الدخول حالياً" },
      { status: 500 }
    );
  }
}
