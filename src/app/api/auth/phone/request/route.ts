import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getCurrentUser,
  hashPhoneOtpCode,
  requireAuthenticatedUser,
} from "@/lib/auth";
import { assertSameOrigin, parseJsonBody } from "@/lib/http";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { normalizeEgyptPhone } from "@/lib/phone";
import { sendPhoneOtpMessage } from "@/lib/sms";
import { phoneOtpRequestSchema } from "@/lib/validations";
import { recordAuditLog } from "@/lib/audit";

const COOLDOWN_MS = 60 * 1000;
const WINDOW_MS = 15 * 60 * 1000;
const MAX_OTP_PER_WINDOW = 5;
const OTP_TTL_MS = 5 * 60 * 1000;

export async function POST(request: NextRequest) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const ip = getClientIp(request);
    const ipLimit = checkRateLimit({
      key: `phone-otp-req-ip:${ip}`,
      limit: 20,
      windowMs: WINDOW_MS,
      message: "تم تجاوز الحد المسموح لطلبات التحقق مؤقتاً. يرجى المحاولة لاحقاً",
    });
    if (ipLimit.response) return ipLimit.response;

    const json = await parseJsonBody(request);
    if (json.errorResponse) return json.errorResponse;

    const parsed = phoneOtpRequestSchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "رقم الموبايل غير صالح" },
        { status: 400 }
      );
    }

    const normalizedPhone = normalizeEgyptPhone(parsed.data.phone);
    if (!normalizedPhone) {
      return NextResponse.json(
        {
          error:
            "يرجى إدخال رقم موبايل مصري صحيح (مثال: 010xxxxxxxx أو 011 / 012 / 015)",
        },
        { status: 400 }
      );
    }

    const { purpose, locale } = parsed.data;
    let currentUserId: string | null = null;

    if (purpose === "VERIFY_PHONE") {
      const auth = await requireAuthenticatedUser(
        "يرجى تسجيل الدخول لتأكيد رقم الموبايل"
      );
      if (!auth.user) return auth.errorResponse;
      currentUserId = auth.user.id;
    } else {
      const current = await getCurrentUser();
      currentUserId = current?.id ?? null;
    }

    const now = new Date();
    const windowStart = new Date(now.getTime() - WINDOW_MS);
    const recentOtps = await prisma.phoneOtp.findMany({
      where: {
        phone: normalizedPhone,
        createdAt: { gte: windowStart },
      },
      orderBy: { createdAt: "desc" },
      select: { id: true, createdAt: true },
    });

    const latest = recentOtps[0];
    if (latest) {
      const elapsed = now.getTime() - latest.createdAt.getTime();
      if (elapsed < COOLDOWN_MS) {
        const retryAfter = Math.max(1, Math.ceil((COOLDOWN_MS - elapsed) / 1000));
        return NextResponse.json(
          {
            error: `يرجى الانتظار ${retryAfter} ثانية قبل طلب كود تحقق جديد`,
            retryAfterSeconds: retryAfter,
          },
          {
            status: 429,
            headers: { "Retry-After": String(retryAfter) },
          }
        );
      }
    }

    if (recentOtps.length >= MAX_OTP_PER_WINDOW) {
      return NextResponse.json(
        {
          error:
            "تم بلوغ الحد الأقصى لإرسال أكواد التحقق لهذا الرقم (5 رسائل كل 15 دقيقة). يرجى المحاولة لاحقاً",
        },
        {
          status: 429,
          headers: { "Retry-After": "900" },
        }
      );
    }

    // Never allow passwordless OTP login bypass for ADMIN accounts
    if (purpose === "LOGIN") {
      const possibleAdmins = await prisma.user.findMany({
        where: { role: "ADMIN" },
        select: { id: true, phone: true },
      });
      const matchesAdmin = possibleAdmins.some(
        (adm) => normalizeEgyptPhone(adm.phone) === normalizedPhone
      );
      if (matchesAdmin) {
        await recordAuditLog({
          actorId: null,
          actorRole: "ADMIN",
          action: "AUTH_ADMIN_OTP_BLOCKED",
          targetType: "User",
          request,
          metadata: { stage: "request" },
        });
        return NextResponse.json(
          {
            error:
              "دخول حسابات الإدارة غير مسموح عبر كود الهاتف. استخدم البريد الإلكتروني وكلمة المرور.",
          },
          { status: 403 }
        );
      }
    }

    const otpCode = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
    const codeHash = hashPhoneOtpCode(normalizedPhone, otpCode);
    const expiresAt = new Date(now.getTime() + OTP_TTL_MS);

    await prisma.$transaction(async (tx) => {
      await tx.phoneOtp.updateMany({
        where: {
          phone: normalizedPhone,
          purpose,
          usedAt: null,
        },
        data: { usedAt: now },
      });

      await tx.phoneOtp.create({
        data: {
          phone: normalizedPhone,
          userId: currentUserId,
          purpose,
          codeHash,
          attempts: 0,
          expiresAt,
          ipAddress: ip,
        },
      });
    });

    await sendPhoneOtpMessage({
      phone: normalizedPhone,
      code: otpCode,
      purpose,
      locale,
    });

    await recordAuditLog({
      actorId: currentUserId,
      actorRole: currentUserId ? "USER" : "GUEST",
      action: "AUTH_PHONE_OTP_REQUESTED",
      targetType: "PhoneOtp",
      request,
      metadata: { purpose },
    });

    return NextResponse.json({
      ok: true,
      phone: normalizedPhone,
      cooldownSeconds: 60,
    });
  } catch {
    return NextResponse.json(
      { error: "تعذر إرسال كود التحقق حالياً" },
      { status: 500 }
    );
  }
}
