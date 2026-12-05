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

    const email = parsed.data.email.toLowerCase();
    const acctLimit = checkRateLimit({
      key: `forgot-acct:${ip}:${email}`,
      limit: 5,
      windowMs: 15 * 60 * 1000,
      message: "تم تجاوز الحد المسموح لهذا البريد الإلكتروني مؤقتاً",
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

    if (user && user.isActive) {
      const { rawToken, tokenHash } = generateOpaqueAuthToken();
      const now = new Date();
      const expiresAt = new Date(Date.now() + RESET_TTL_MS);

      await prisma.$transaction(async (tx) => {
        await tx.authToken.updateMany({
          where: {
            userId: user.id,
            purpose: "PASSWORD_RESET",
            usedAt: null,
          },
          data: { usedAt: now },
        });

        await tx.authToken.create({
          data: {
            userId: user.id,
            purpose: "PASSWORD_RESET",
            tokenHash,
            expiresAt,
          },
        });
      });

      const resetUrl = `${resolveAppBaseUrl(
        request
      )}/auth/reset-password?token=${encodeURIComponent(rawToken)}`;

      await sendPasswordResetEmail({
        to: user.email,
        name: user.name,
        resetUrl,
        locale: parsed.data.locale,
      });

      await recordAuditLog({
        actorId: user.id,
        actorRole: user.role,
        action: "AUTH_PASSWORD_RESET_REQUESTED",
        targetType: "User",
        targetId: user.id,
        request,
      });
    }

    // Always return identical generic message to prevent email enumeration
    return NextResponse.json({
      ok: true,
      message:
        "إذا كان البريد الإلكتروني مسجلاً لدينا، ستصلك رسالة تتضمن رابط إعادة تعيين كلمة المرور خلال لحظات.",
    });
  } catch {
    return NextResponse.json(
      { error: "تعذر تنفيذ الطلب حالياً" },
      { status: 500 }
    );
  }
}
