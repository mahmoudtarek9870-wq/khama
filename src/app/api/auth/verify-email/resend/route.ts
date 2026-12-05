import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashEmailOtpCode } from "@/lib/auth";
import { assertSameOrigin, parseJsonBody } from "@/lib/http";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { sendEmailVerificationOtp } from "@/lib/mailer";
import { emailOtpResendSchema } from "@/lib/validations";
import { recordAuditLog } from "@/lib/audit";

const COOLDOWN_MS = 60 * 1000;
const WINDOW_MS = 15 * 60 * 1000;
const MAX_OTP_PER_WINDOW = 5;
const EMAIL_OTP_TTL_MS = 10 * 60 * 1000;

export async function POST(request: NextRequest) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const ip = getClientIp(request);
    const ipLimit = checkRateLimit({
      key: `email-otp-resend-ip:${ip}`,
      limit: 20,
      windowMs: WINDOW_MS,
      message:
        "تم تجاوز الحد المسموح لإعادة إرسال أكواد التفعيل مؤقتاً. يرجى المحاولة لاحقاً",
    });
    if (ipLimit.response) return ipLimit.response;

    const json = await parseJsonBody(request);
    if (json.errorResponse) return json.errorResponse;

    const parsed = emailOtpResendSchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "البريد الإلكتروني غير صحيح" },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        emailVerifiedAt: true,
      },
    });

    // Uniform generic success response for unknown or already-verified emails (anti-enumeration)
    if (!user || !user.isActive || user.emailVerifiedAt) {
      return NextResponse.json({
        ok: true,
        cooldownSeconds: 60,
      });
    }

    const now = new Date();
    const windowStart = new Date(now.getTime() - WINDOW_MS);
    const recentOtps = await prisma.emailOtp.findMany({
      where: {
        email,
        purpose: "VERIFY_EMAIL",
        createdAt: { gte: windowStart },
      },
      orderBy: { createdAt: "desc" },
      select: { id: true, createdAt: true },
    });

    const latest = recentOtps[0];
    if (latest) {
      const elapsed = now.getTime() - latest.createdAt.getTime();
      if (elapsed < COOLDOWN_MS) {
        const retryAfter = Math.max(
          1,
          Math.ceil((COOLDOWN_MS - elapsed) / 1000)
        );
        return NextResponse.json(
          {
            error: `يرجى الانتظار ${retryAfter} ثانية قبل طلب كود تفعيل جديد`,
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
            "تم بلوغ الحد الأقصى لإرسال أكواد التفعيل لهذا البريد (5 رسائل كل 15 دقيقة). يرجى المحاولة لاحقاً",
        },
        {
          status: 429,
          headers: { "Retry-After": "900" },
        }
      );
    }

    const otpCode = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
    const codeHash = hashEmailOtpCode(email, otpCode);
    const expiresAt = new Date(now.getTime() + EMAIL_OTP_TTL_MS);

    await prisma.$transaction(async (tx) => {
      await tx.emailOtp.updateMany({
        where: {
          email,
          purpose: "VERIFY_EMAIL",
          consumedAt: null,
        },
        data: { consumedAt: now },
      });

      await tx.emailOtp.create({
        data: {
          userId: user.id,
          email,
          purpose: "VERIFY_EMAIL",
          codeHash,
          expiresAt,
          ipAddress: ip,
        },
      });
    });

    const delivery = await sendEmailVerificationOtp({
      to: user.email,
      name: user.name,
      code: otpCode,
      locale: parsed.data.locale,
    });

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: "AUTH_EMAIL_OTP_RESENT",
      targetType: "User",
      targetId: user.id,
      request,
      metadata: {
        provider: delivery.provider,
        delivered: delivery.ok,
      },
    });

    return NextResponse.json({
      ok: true,
      cooldownSeconds: 60,
    });
  } catch {
    return NextResponse.json(
      { error: "تعذر إعادة إرسال كود التفعيل حالياً" },
      { status: 500 }
    );
  }
}
