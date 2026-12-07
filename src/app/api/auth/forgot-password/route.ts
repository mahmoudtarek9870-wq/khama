import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { generateOpaqueAuthToken } from "@/lib/auth";
import { assertSameOrigin, parseJsonBody } from "@/lib/http";
import { resolveAppBaseUrl, sendPasswordResetEmail } from "@/lib/mailer";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { forgotPasswordSchema } from "@/lib/validations";
import { recordAuditLog } from "@/lib/audit";

const RESET_TTL_MS = 30 * 60 * 1000;

export async function POST(request: NextRequest) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const ip = getClientIp(request);
    const ipLimit = checkRateLimit({
      key: `forgot-ip:${ip}`,
      limit: 20,
      windowMs: 15 * 60 * 1000,
      message: "تم تجاوز الحد المسموح لطلبات استعادة كلمة المرور مؤقتاً",
    });
    if (ipLimit.response) return ipLimit.response;

    const json = await parseJsonBody(request);
    if (json.errorResponse) return json.errorResponse;

    const parsed = forgotPasswordSchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "البريد الإلكتروني غير صحيح" },
        { status: 400 }
      );
    }

    const isEn = parsed.data.locale === "en";
    const email = parsed.data.email.toLowerCase();
    const acctLimit = checkRateLimit({
      key: `forgot-acct:${ip}:${email}`,
      limit: 5,
      windowMs: 15 * 60 * 1000,
      message: isEn
        ? "Too many password reset requests for this email. Please wait a few minutes."
        : "تم تجاوز الحد المسموح لهذا البريد الإلكتروني مؤقتاً",
    });
    if (acctLimit.response) return acctLimit.response;

    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
      },
    });

    if (!user) {
      return NextResponse.json(
        {
          code: "EMAIL_NOT_FOUND",
          error: isEn
            ? "This email is not registered"
            : "هذا البريد غير مسجل لدينا",
        },
        { status: 404 }
      );
    }

    if (!user.isActive) {
      return NextResponse.json(
        {
          code: "ACCOUNT_DISABLED",
          error: isEn
            ? "This account is currently disabled"
            : "هذا الحساب معطّل حالياً، يرجى التواصل مع الدعم",
        },
        { status: 403 }
      );
    }

    const { rawToken, tokenHash } = generateOpaqueAuthToken();
    const now = new Date();
    const expiresAt = new Date(Date.now() + RESET_TTL_MS);

    const createdToken = await prisma.$transaction(async (tx) => {
      await tx.authToken.updateMany({
        where: {
          userId: user.id,
          purpose: "PASSWORD_RESET",
          usedAt: null,
        },
        data: { usedAt: now },
      });

      return tx.authToken.create({
        data: {
          userId: user.id,
          purpose: "PASSWORD_RESET",
          tokenHash,
          expiresAt,
        },
        select: { id: true },
      });
    });

    const resetUrl = `${resolveAppBaseUrl(
      request
    )}/auth/reset-password?token=${encodeURIComponent(rawToken)}`;

    const mailResult = await sendPasswordResetEmail({
      to: user.email,
      name: user.name,
      resetUrl,
      locale: parsed.data.locale,
    });

    if (!mailResult.ok) {
      console.warn(
        `[forgot-password] Failed to dispatch reset email via ${mailResult.provider} for user ${user.id}`
      );
      await prisma.authToken
        .update({
          where: { id: createdToken.id },
          data: { usedAt: new Date() },
        })
        .catch(() => {});

      return NextResponse.json(
        {
          code: "EMAIL_SEND_FAILED",
          error: isEn
            ? "Could not send password reset email right now. Please try again later."
            : "تعذر إرسال رسالة استعادة كلمة المرور حالياً، يرجى المحاولة لاحقاً.",
        },
        { status: 503 }
      );
    }

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: "AUTH_PASSWORD_RESET_REQUESTED",
      targetType: "User",
      targetId: user.id,
      request,
    });

    return NextResponse.json({
      ok: true,
      sent: true,
    });
  } catch {
    return NextResponse.json(
      { error: "تعذر تنفيذ الطلب حالياً" },
      { status: 500 }
    );
  }
}
