import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashEmailOtpCode, hashPassword } from "@/lib/auth";
import { assertSameOrigin, parseJsonBody } from "@/lib/http";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { normalizeEgyptPhone } from "@/lib/phone";
import { sendEmailVerificationOtp } from "@/lib/mailer";
import { registerSchema } from "@/lib/validations";
import { recordAuditLog } from "@/lib/audit";

const EMAIL_OTP_TTL_MS = 10 * 60 * 1000;

export async function POST(request: NextRequest) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const ip = getClientIp(request);
    const limitCheck = checkRateLimit({
      key: `register:${ip}`,
      limit: 10,
      windowMs: 15 * 60 * 1000,
      message:
        "تم تجاوز الحد المسموح لتسجيل الحسابات. يرجى الانتظار والمحاولة لاحقاً",
    });
    if (limitCheck.response) return limitCheck.response;

    const json = await parseJsonBody(request);
    if (json.errorResponse) return json.errorResponse;

    const parsed = registerSchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "بيانات التسجيل غير مكتملة",
        },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const normalizedPhone = normalizeEgyptPhone(parsed.data.phone);
    if (!normalizedPhone) {
      return NextResponse.json(
        { error: "يرجى إدخال رقم موبايل مصري صحيح (مثال: 010XXXXXXXX)" },
        { status: 400 }
      );
    }

    const [existingEmail, existingPhone] = await Promise.all([
      prisma.user.findUnique({ where: { email }, select: { id: true } }),
      prisma.user.findFirst({
        where: { phone: normalizedPhone },
        select: { id: true },
      }),
    ]);

    if (existingEmail) {
      return NextResponse.json(
        { error: "هذا البريد الإلكتروني مسجل بالفعل" },
        { status: 409 }
      );
    }
    if (existingPhone) {
      return NextResponse.json(
        { error: "رقم الموبايل مسجل بالفعل لحساب آخر" },
        { status: 409 }
      );
    }

    const now = new Date();
    const otpCode = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
    const codeHash = hashEmailOtpCode(email, otpCode);
    const expiresAt = new Date(now.getTime() + EMAIL_OTP_TTL_MS);

    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          name: parsed.data.name,
          email,
          phone: normalizedPhone,
          passwordHash: hashPassword(parsed.data.password),
          role: "CUSTOMER",
          shoppingPreference: parsed.data.shoppingPreference ?? "ALL",
          emailVerifiedAt: null,
          phoneVerifiedAt: null,
        },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          role: true,
          shoppingPreference: true,
        },
      });

      await tx.emailOtp.create({
        data: {
          userId: created.id,
          email,
          purpose: "VERIFY_EMAIL",
          codeHash,
          expiresAt,
          ipAddress: ip,
        },
      });

      return created;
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
      action: "AUTH_REGISTER_OTP_SENT",
      targetType: "User",
      targetId: user.id,
      request,
      metadata: {
        provider: delivery.provider,
        delivered: delivery.ok,
      },
    });

    return NextResponse.json(
      {
        ok: true,
        requiresEmailVerification: true,
        email: user.email,
        cooldownSeconds: 60,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role,
          shoppingPreference: user.shoppingPreference,
        },
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "تعذر إنشاء الحساب" },
      { status: 500 }
    );
  }
}
