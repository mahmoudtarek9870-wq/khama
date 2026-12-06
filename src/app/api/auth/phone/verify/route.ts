import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  requireAuthenticatedUser,
  resolveUserVendorAndAccess,
  VENDOR_SUMMARY_SELECT,
  verifyPhoneOtpHash,
} from "@/lib/auth";
import { assertSameOrigin, parseJsonBody, SafeDomainError } from "@/lib/http";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { normalizeEgyptPhone } from "@/lib/phone";
import { phoneOtpVerifySchema } from "@/lib/validations";
import { recordAuditLog } from "@/lib/audit";

const MAX_OTP_ATTEMPTS = 5;

const USER_DTO_SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  sandboxVendorSlug: true,
  shoppingPreference: true,
  isActive: true,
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
    const auth = await requireAuthenticatedUser(
      "يرجى تسجيل الدخول لتأكيد رقم الموبايل"
    );
    if (!auth.user) return auth.errorResponse;
    const verifiedActorId = auth.user.id;

    const ip = getClientIp(request);
    const ipLimit = checkRateLimit({
      key: `phone-otp-verify-ip:${ip}`,
      limit: 25,
      windowMs: 15 * 60 * 1000,
      message: "تم تجاوز عدد محاولات التحقق من الكود. يرجى الانتظار والمحاولة لاحقاً",
    });
    if (ipLimit.response) return ipLimit.response;

    const json = await parseJsonBody(request);
    if (json.errorResponse) return json.errorResponse;

    const parsed = phoneOtpVerifySchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات التحقق غير صالحة" },
        { status: 400 }
      );
    }

    const normalizedPhone = normalizeEgyptPhone(parsed.data.phone);
    if (!normalizedPhone) {
      return NextResponse.json(
        { error: "رقم الموبايل المصري غير صحيح" },
        { status: 400 }
      );
    }

    const { purpose, code } = parsed.data;
    const now = new Date();

    const otpRow = await prisma.phoneOtp.findFirst({
      where: {
        phone: normalizedPhone,
        purpose,
        usedAt: null,
        expiresAt: { gt: now },
      },
      orderBy: { createdAt: "desc" },
    });

    if (!otpRow || otpRow.attempts >= MAX_OTP_ATTEMPTS) {
      return NextResponse.json(
        { error: "كود التحقق غير موجود أو منتهي الصلاحية. اطلب كوداً جديداً" },
        { status: 400 }
      );
    }

    if (otpRow.userId && otpRow.userId !== verifiedActorId) {
      return NextResponse.json(
        { error: "هذا الكود غير مخصص لحسابك الحالي" },
        { status: 403 }
      );
    }

    const codeMatches = verifyPhoneOtpHash(normalizedPhone, code, otpRow.codeHash);
    if (!codeMatches) {
      const nextAttempts = otpRow.attempts + 1;
      await prisma.phoneOtp.update({
        where: { id: otpRow.id },
        data: {
          attempts: { increment: 1 },
          ...(nextAttempts >= MAX_OTP_ATTEMPTS ? { usedAt: now } : {}),
        },
      });
      await recordAuditLog({
        actorId: verifiedActorId,
        actorRole: auth.user.role,
        action: "AUTH_PHONE_OTP_FAILED",
        targetType: "PhoneOtp",
        targetId: otpRow.id,
        request,
        metadata: { attempts: nextAttempts, lockedOut: nextAttempts >= MAX_OTP_ATTEMPTS },
      });
      return NextResponse.json(
        {
          error:
            nextAttempts >= MAX_OTP_ATTEMPTS
              ? "تم إيقاف هذا الكود بعد 5 محاولات خاطئة. يرجى طلب كود جديد"
              : "كود التحقق غير صحيح",
        },
        { status: 401 }
      );
    }

    const updatedUser = await prisma.$transaction(async (tx) => {
      const conflict = await tx.user.findFirst({
        where: {
          phone: normalizedPhone,
          id: { not: verifiedActorId },
        },
        select: { id: true },
      });
      if (conflict) {
        throw new SafeDomainError("رقم الموبايل مسجل بالفعل لحساب آخر", 409);
      }

      const claimed = await tx.phoneOtp.updateMany({
        where: {
          id: otpRow.id,
          usedAt: null,
          attempts: { lt: MAX_OTP_ATTEMPTS },
        },
        data: { usedAt: now },
      });
      if (claimed.count !== 1) {
        throw new SafeDomainError("تم استخدام هذا الكود بالفعل", 409);
      }

      await tx.phoneOtp.updateMany({
        where: {
          phone: normalizedPhone,
          purpose,
          usedAt: null,
        },
        data: { usedAt: now },
      });

      return tx.user.update({
        where: { id: verifiedActorId },
        data: {
          phone: normalizedPhone,
          phoneVerifiedAt: now,
        },
        select: USER_DTO_SELECT,
      });
    });

    await recordAuditLog({
      actorId: updatedUser.id,
      actorRole: updatedUser.role,
      action: "AUTH_PHONE_VERIFIED",
      targetType: "User",
      targetId: updatedUser.id,
      request,
    });

    const access = await resolveUserVendorAndAccess({
      role: updatedUser.role,
      directVendor: updatedUser.vendor,
      sandboxVendorSlug: updatedUser.sandboxVendorSlug,
    });

    return NextResponse.json({
      ok: true,
      user: {
        id: updatedUser.id,
        name: updatedUser.name,
        email: updatedUser.email,
        phone: updatedUser.phone,
        role: updatedUser.role,
        shoppingPreference: updatedUser.shoppingPreference,
        mustSetPassword: updatedUser.mustSetPassword,
        twoFactorEnabled: updatedUser.twoFactorEnabled,
        emailVerifiedAt: updatedUser.emailVerifiedAt
          ? updatedUser.emailVerifiedAt.toISOString()
          : null,
        phoneVerifiedAt: updatedUser.phoneVerifiedAt
          ? updatedUser.phoneVerifiedAt.toISOString()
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
      { error: "تعذر التحقق من رقم الموبايل حالياً" },
      { status: 500 }
    );
  }
}
