import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  clearTwoFactorChallengeCookie,
  hashPassword,
  requireAuthenticatedUser,
  setSessionCookie,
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
} as const;

export async function POST(request: NextRequest) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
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

    const { purpose, code, name } = parsed.data;
    let verifiedActorId: string | null = null;
    if (purpose === "VERIFY_PHONE") {
      const auth = await requireAuthenticatedUser(
        "يرجى تسجيل الدخول لتأكيد رقم الموبايل"
      );
      if (!auth.user) return auth.errorResponse;
      verifiedActorId = auth.user.id;
    }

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

    if (
      purpose === "VERIFY_PHONE" &&
      otpRow.userId &&
      otpRow.userId !== verifiedActorId
    ) {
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
        actorRole: verifiedActorId ? "USER" : "GUEST",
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

    const txResult = await prisma.$transaction(async (tx) => {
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

      if (purpose === "VERIFY_PHONE" && verifiedActorId) {
        const updatedUser = await tx.user.update({
          where: { id: verifiedActorId },
          data: {
            phone: normalizedPhone,
            phoneVerifiedAt: now,
          },
          select: USER_DTO_SELECT,
        });
        return { mode: "VERIFIED" as const, user: updatedUser };
      }

      // purpose === "LOGIN": locate user by exact or normalized Egyptian mobile tail
      const tail9 = normalizedPhone.slice(-9);
      const candidates = await tx.user.findMany({
        where: {
          OR: [{ phone: normalizedPhone }, { phone: { endsWith: tail9 } }],
        },
        select: USER_DTO_SELECT,
      });
      const existingUser = candidates.find(
        (u) => normalizeEgyptPhone(u.phone) === normalizedPhone
      );

      if (existingUser) {
        if (existingUser.role === "ADMIN") {
          throw new SafeDomainError(
            "دخول حسابات الإدارة غير مسموح عبر كود الهاتف",
            403
          );
        }
        if (!existingUser.isActive || existingUser.mustSetPassword) {
          throw new SafeDomainError(
            "هذا الحساب معطّل أو بانتظار تعيين كلمة المرور",
            401
          );
        }

        const updatedUser = await tx.user.update({
          where: { id: existingUser.id },
          data: {
            phone: normalizedPhone,
            phoneVerifiedAt: existingUser.phoneVerifiedAt ?? now,
          },
          select: USER_DTO_SELECT,
        });
        return { mode: "LOGIN" as const, user: updatedUser };
      }

      const createdUser = await tx.user.create({
        data: {
          name: name?.trim() || `عميل ${normalizedPhone.slice(-4)}`,
          email: `user-${normalizedPhone}-${crypto.randomBytes(3).toString("hex")}@phone.mersal.eg`,
          phone: normalizedPhone,
          passwordHash: hashPassword(crypto.randomBytes(24).toString("hex")),
          role: "CUSTOMER",
          phoneVerifiedAt: now,
          mustSetPassword: false,
        },
        select: USER_DTO_SELECT,
      });

      return { mode: "REGISTER" as const, user: createdUser };
    });

    if (txResult.mode === "LOGIN" || txResult.mode === "REGISTER") {
      await clearTwoFactorChallengeCookie();
      await setSessionCookie(txResult.user.id, txResult.user.tokenVersion);
      await recordAuditLog({
        actorId: txResult.user.id,
        actorRole: txResult.user.role,
        action:
          txResult.mode === "REGISTER"
            ? "AUTH_PHONE_OTP_REGISTER"
            : "AUTH_PHONE_OTP_LOGIN",
        targetType: "User",
        targetId: txResult.user.id,
        request,
      });
    } else {
      await recordAuditLog({
        actorId: txResult.user.id,
        actorRole: txResult.user.role,
        action: "AUTH_PHONE_VERIFIED",
        targetType: "User",
        targetId: txResult.user.id,
        request,
      });
    }

    return NextResponse.json({
      ok: true,
      phone: normalizedPhone,
      phoneVerifiedAt: txResult.user.phoneVerifiedAt
        ? txResult.user.phoneVerifiedAt.toISOString()
        : null,
      user: {
        id: txResult.user.id,
        name: txResult.user.name,
        email: txResult.user.email,
        phone: txResult.user.phone,
        role: txResult.user.role,
        mustSetPassword: txResult.user.mustSetPassword,
        twoFactorEnabled: txResult.user.twoFactorEnabled,
        phoneVerifiedAt: txResult.user.phoneVerifiedAt
          ? txResult.user.phoneVerifiedAt.toISOString()
          : null,
        vendor: txResult.user.vendor,
      },
    });
  } catch (err) {
    if (err instanceof SafeDomainError) {
      if (err.status === 403) {
        await recordAuditLog({
          action: "AUTH_ADMIN_OTP_BLOCKED",
          targetType: "User",
          request,
          metadata: { stage: "verify" },
        });
      }
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "تعذر التحقق من كود الهاتف حالياً" },
      { status: 500 }
    );
  }
}
