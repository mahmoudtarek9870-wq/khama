import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashOpaqueToken, hashPassword } from "@/lib/auth";
import { assertSameOrigin, parseJsonBody, SafeDomainError } from "@/lib/http";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { resetPasswordSchema } from "@/lib/validations";
import { recordAuditLog } from "@/lib/audit";

export async function POST(request: NextRequest) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const ip = getClientIp(request);
    const limitCheck = checkRateLimit({
      key: `reset-pwd:${ip}`,
      limit: 10,
      windowMs: 15 * 60 * 1000,
      message: "تم تجاوز الحد المسموح لمحاولات تعيين كلمة المرور مؤقتاً",
    });
    if (limitCheck.response) return limitCheck.response;

    const json = await parseJsonBody(request);
    if (json.errorResponse) return json.errorResponse;

    const parsed = resetPasswordSchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ??
            "رابط إعادة التعيين أو كلمة المرور غير صالحة",
        },
        { status: 400 }
      );
    }

    const tokenHash = hashOpaqueToken(parsed.data.token);
    const now = new Date();

    const outcome = await prisma.$transaction(async (tx) => {
      const tokenRow = await tx.authToken.findUnique({
        where: { tokenHash },
        include: {
          user: {
            select: {
              id: true,
              role: true,
              isActive: true,
              emailVerifiedAt: true,
            },
          },
        },
      });

      if (
        !tokenRow ||
        tokenRow.usedAt !== null ||
        tokenRow.expiresAt <= now ||
        (tokenRow.purpose !== "PASSWORD_RESET" &&
          tokenRow.purpose !== "VENDOR_ACTIVATION") ||
        !tokenRow.user.isActive
      ) {
        throw new SafeDomainError(
          "رابط إعادة التعيين أو التفعيل غير صالح أو انتهت صلاحيته",
          400
        );
      }

      const claimed = await tx.authToken.updateMany({
        where: {
          id: tokenRow.id,
          usedAt: null,
        },
        data: { usedAt: now },
      });

      if (claimed.count !== 1) {
        throw new SafeDomainError(
          "تم استخدام هذا الرابط بالفعل، يرجى طلب رابط جديد",
          400
        );
      }

      // Invalidate any other pending reset/activation tokens for this user
      await tx.authToken.updateMany({
        where: {
          userId: tokenRow.userId,
          usedAt: null,
        },
        data: { usedAt: now },
      });

      await tx.user.update({
        where: { id: tokenRow.userId },
        data: {
          passwordHash: hashPassword(parsed.data.newPassword),
          mustSetPassword: false,
          emailVerifiedAt: tokenRow.user.emailVerifiedAt ?? now,
          tokenVersion: { increment: 1 },
        },
      });

      return {
        userId: tokenRow.userId,
        userRole: tokenRow.user.role,
        purpose: tokenRow.purpose,
      };
    });

    await recordAuditLog({
      actorId: outcome.userId,
      actorRole: outcome.userRole,
      action:
        outcome.purpose === "VENDOR_ACTIVATION"
          ? "AUTH_VENDOR_ACTIVATED"
          : "AUTH_PASSWORD_RESET_COMPLETED",
      targetType: "User",
      targetId: outcome.userId,
      request,
    });

    return NextResponse.json({ ok: true, purpose: outcome.purpose });
  } catch (err) {
    if (err instanceof SafeDomainError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "تعذر تحديث كلمة المرور حالياً" },
      { status: 500 }
    );
  }
}
