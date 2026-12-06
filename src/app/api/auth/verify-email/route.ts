import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  clearSessionCookie,
  clearTwoFactorChallengeCookie,
  resolveUserVendorAndAccess,
  setSessionCookie,
  setTwoFactorChallengeCookie,
  VENDOR_SUMMARY_SELECT,
  verifyEmailOtpHash,
} from "@/lib/auth";
import { assertSameOrigin, parseJsonBody, SafeDomainError } from "@/lib/http";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { emailOtpVerifySchema } from "@/lib/validations";
import { recordAuditLog } from "@/lib/audit";

const MAX_EMAIL_OTP_ATTEMPTS = 5;

const USER_DTO_SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  sandboxVendorSlug: true,
  shoppingPreference: true,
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
      key: `email-otp-verify-ip:${ip}`,
      limit: 25,
      windowMs: 15 * 60 * 1000,
      message:
        "تم تجاوز عدد محاولات تأكيد البريد الإلكتروني. يرجى الانتظار والمحاولة لاحقاً",
    });
    if (ipLimit.response) return ipLimit.response;

    const json = await parseJsonBody(request);
    if (json.errorResponse) return json.errorResponse;

    const parsed = emailOtpVerifySchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات التحقق غير صالحة" },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const code = parsed.data.code;
    const now = new Date();

    const otpRow = await prisma.emailOtp.findFirst({
      where: {
        email,
        purpose: "VERIFY_EMAIL",
        consumedAt: null,
        expiresAt: { gt: now },
      },
      orderBy: { createdAt: "desc" },
    });

    if (!otpRow || otpRow.attempts >= MAX_EMAIL_OTP_ATTEMPTS) {
      return NextResponse.json(
        {
          error:
            "كود التحقق غير موجود أو منتهي الصلاحية. يمكنك طلب إرسال كود جديد",
        },
        { status: 400 }
      );
    }

    const codeMatches = verifyEmailOtpHash(email, code, otpRow.codeHash);
    if (!codeMatches) {
      const nextAttempts = otpRow.attempts + 1;
      await prisma.emailOtp.update({
        where: { id: otpRow.id },
        data: {
          attempts: { increment: 1 },
          ...(nextAttempts >= MAX_EMAIL_OTP_ATTEMPTS ? { consumedAt: now } : {}),
        },
      });
      await recordAuditLog({
        actorId: otpRow.userId,
        actorRole: "GUEST",
        action: "AUTH_EMAIL_OTP_FAILED",
        targetType: "EmailOtp",
        targetId: otpRow.id,
        request,
        metadata: {
          attempts: nextAttempts,
          lockedOut: nextAttempts >= MAX_EMAIL_OTP_ATTEMPTS,
        },
      });
      return NextResponse.json(
        {
          error:
            nextAttempts >= MAX_EMAIL_OTP_ATTEMPTS
              ? "تم إيقاف هذا الكود بعد 5 محاولات خاطئة. يرجى طلب كود جديد"
              : "كود التحقق غير صحيح",
        },
        { status: 401 }
      );
    }

    const verifiedUser = await prisma.$transaction(async (tx) => {
      const claimed = await tx.emailOtp.updateMany({
        where: {
          id: otpRow.id,
          consumedAt: null,
          attempts: { lt: MAX_EMAIL_OTP_ATTEMPTS },
        },
        data: { consumedAt: now },
      });
      if (claimed.count !== 1) {
        throw new SafeDomainError("تم استخدام هذا الكود بالفعل", 409);
      }

      await tx.emailOtp.updateMany({
        where: {
          email,
          purpose: "VERIFY_EMAIL",
          consumedAt: null,
        },
        data: { consumedAt: now },
      });

      const targetUser = await tx.user.findUnique({
        where: { email },
        select: { id: true, isActive: true, emailVerifiedAt: true },
      });
      if (!targetUser || !targetUser.isActive) {
        throw new SafeDomainError("تعذر تفعيل هذا الحساب", 403);
      }

      return tx.user.update({
        where: { id: targetUser.id },
        data: {
          emailVerifiedAt: targetUser.emailVerifiedAt ?? now,
        },
        select: USER_DTO_SELECT,
      });
    });

    await recordAuditLog({
      actorId: verifiedUser.id,
      actorRole: verifiedUser.role,
      action: "AUTH_EMAIL_VERIFIED",
      targetType: "User",
      targetId: verifiedUser.id,
      request,
    });

    if (verifiedUser.role === "ADMIN" && verifiedUser.twoFactorEnabled) {
      await clearSessionCookie();
      await setTwoFactorChallengeCookie(
        verifiedUser.id,
        verifiedUser.tokenVersion
      );
      return NextResponse.json({ ok: true, requiresTwoFactor: true });
    }

    await clearTwoFactorChallengeCookie();
    await setSessionCookie(verifiedUser.id, verifiedUser.tokenVersion);

    const access = await resolveUserVendorAndAccess({
      role: verifiedUser.role,
      directVendor: verifiedUser.vendor,
      sandboxVendorSlug: verifiedUser.sandboxVendorSlug,
    });

    return NextResponse.json({
      ok: true,
      user: {
        id: verifiedUser.id,
        name: verifiedUser.name,
        email: verifiedUser.email,
        phone: verifiedUser.phone,
        role: verifiedUser.role,
        shoppingPreference: verifiedUser.shoppingPreference,
        mustSetPassword: verifiedUser.mustSetPassword,
        twoFactorEnabled: verifiedUser.twoFactorEnabled,
        emailVerifiedAt: verifiedUser.emailVerifiedAt
          ? verifiedUser.emailVerifiedAt.toISOString()
          : null,
        phoneVerifiedAt: verifiedUser.phoneVerifiedAt
          ? verifiedUser.phoneVerifiedAt.toISOString()
          : null,
        hasVendorAccess: access.hasVendorAccess,
        vendor: access.vendor,
      },
    });
  } catch (err) {
    if (err instanceof SafeDomainError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "تعذر تأكيد البريد الإلكتروني حالياً" },
      { status: 500 }
    );
  }
}
