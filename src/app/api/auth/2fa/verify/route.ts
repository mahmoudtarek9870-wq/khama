import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  clearTwoFactorChallengeCookie,
  getTwoFactorChallengeFromCookie,
  resolveUserVendorAndAccess,
  setSessionCookie,
  VENDOR_SUMMARY_SELECT,
} from "@/lib/auth";
import { assertSameOrigin, parseJsonBody } from "@/lib/http";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { twoFactorVerifySchema } from "@/lib/validations";
import {
  consumeBackupCode,
  decryptTotpSecret,
  verifyTotpCode,
} from "@/lib/totp";
import { recordAuditLog } from "@/lib/audit";

export async function POST(request: NextRequest) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const challenge = await getTwoFactorChallengeFromCookie();
    if (!challenge) {
      return NextResponse.json(
        {
          error: "انتهت صلاحية جلسة التحقق الثنائي. يرجى تسجيل الدخول مرة أخرى",
        },
        { status: 401 }
      );
    }

    const ip = getClientIp(request);
    const limitCheck = checkRateLimit({
      key: `2fa-verify:${challenge.userId}:${ip}`,
      limit: 5,
      windowMs: 15 * 60 * 1000,
      message: "تم تجاوز عدد محاولات كود التحقق الثنائي. يرجى الانتظار والمحاولة لاحقاً",
    });
    if (limitCheck.response) return limitCheck.response;

    const accountLimitCheck = checkRateLimit({
      key: `2fa-verify-user:${challenge.userId}`,
      limit: 8,
      windowMs: 15 * 60 * 1000,
      message: "تم تجاوز عدد محاولات كود التحقق الثنائي لهذا الحساب. يرجى الانتظار والمحاولة لاحقاً",
    });
    if (accountLimitCheck.response) return accountLimitCheck.response;

    const json = await parseJsonBody(request);
    if (json.errorResponse) return json.errorResponse;

    const parsed = twoFactorVerifySchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "كود التحقق غير صالح" },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: challenge.userId },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        sandboxVendorSlug: true,
        isActive: true,
        tokenVersion: true,
        mustSetPassword: true,
        twoFactorEnabled: true,
        twoFactorSecretEnc: true,
        twoFactorBackupCodesJson: true,
        phoneVerifiedAt: true,
        vendor: {
          select: VENDOR_SUMMARY_SELECT,
        },
      },
    });

    if (
      !user ||
      !user.isActive ||
      user.role !== "ADMIN" ||
      user.tokenVersion !== challenge.tv ||
      !user.twoFactorEnabled ||
      !user.twoFactorSecretEnc
    ) {
      await clearTwoFactorChallengeCookie();
      return NextResponse.json(
        { error: "جلسة التحقق غير صالحة" },
        { status: 401 }
      );
    }

    let secretBase32: string;
    try {
      secretBase32 = decryptTotpSecret(user.twoFactorSecretEnc);
    } catch {
      return NextResponse.json(
        { error: "تعذر التحقق من إعدادات المصادقة الثنائية" },
        { status: 500 }
      );
    }

    const submitted = parsed.data.code;
    const totpValid = verifyTotpCode(secretBase32, submitted);
    let usedBackupCode = false;

    if (!totpValid) {
      const backupRes = consumeBackupCode(
        submitted,
        user.twoFactorBackupCodesJson
      );
      if (backupRes.valid) {
        const updated = await prisma.user.updateMany({
          where: {
            id: user.id,
            twoFactorEnabled: true,
            twoFactorBackupCodesJson: user.twoFactorBackupCodesJson,
          },
          data: {
            twoFactorBackupCodesJson: backupRes.remainingJson,
          },
        });
        if (updated.count === 1) {
          usedBackupCode = true;
        }
      }
    }

    if (!totpValid && !usedBackupCode) {
      await recordAuditLog({
        actorId: user.id,
        actorRole: user.role,
        action: "AUTH_ADMIN_2FA_FAILED",
        targetType: "User",
        targetId: user.id,
        request,
      });
      return NextResponse.json(
        { error: "كود التحقق أو رمز الاسترداد غير صحيح" },
        { status: 401 }
      );
    }

    await clearTwoFactorChallengeCookie();
    await setSessionCookie(user.id, user.tokenVersion);
    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: "AUTH_ADMIN_2FA_SUCCESS",
      targetType: "User",
      targetId: user.id,
      request,
      metadata: { usedBackupCode },
    });

    const access = await resolveUserVendorAndAccess({
      role: user.role,
      directVendor: user.vendor,
      sandboxVendorSlug: user.sandboxVendorSlug,
    });

    return NextResponse.json({
      usedBackupCode,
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
        hasVendorAccess: access.hasVendorAccess,
        vendor: access.vendor,
      },
    });
  } catch {
    return NextResponse.json(
      { error: "تعذر إتمام التحقق الثنائي حالياً" },
      { status: 500 }
    );
  }
}
