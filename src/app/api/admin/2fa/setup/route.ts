import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminSession, verifyPassword } from "@/lib/auth";
import { assertSameOrigin, parseJsonBody } from "@/lib/http";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { adminTwoFactorSetupSchema } from "@/lib/validations";
import {
  buildOtpAuthUri,
  encryptTotpSecret,
  generateQrSvgDataUrl,
  generateTotpSecret,
} from "@/lib/totp";
import { recordAuditLog } from "@/lib/audit";

export async function POST(request: NextRequest) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const auth = await requireAdminSession({ allowPending2faSetup: true });
    if (!auth.user) return auth.errorResponse;

    const ip = getClientIp(request);
    const limitCheck = checkRateLimit({
      key: `admin-2fa-setup:${auth.user.id}:${ip}`,
      limit: 10,
      windowMs: 15 * 60 * 1000,
    });
    if (limitCheck.response) return limitCheck.response;

    const json = await parseJsonBody(request);
    if (json.errorResponse) return json.errorResponse;

    const parsed = adminTwoFactorSetupSchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات التحقق غير صالحة" },
        { status: 400 }
      );
    }

    const admin = await prisma.user.findUnique({
      where: { id: auth.user.id },
      select: {
        id: true,
        email: true,
        role: true,
        isActive: true,
        passwordHash: true,
        twoFactorEnabled: true,
      },
    });

    if (
      !admin ||
      !admin.isActive ||
      !verifyPassword(parsed.data.currentPassword, admin.passwordHash)
    ) {
      return NextResponse.json(
        { error: "كلمة المرور الحالية غير صحيحة" },
        { status: 401 }
      );
    }

    if (admin.twoFactorEnabled) {
      return NextResponse.json(
        { error: "المصادقة الثنائية مفعّلة بالفعل — قم بتعطيلها أولاً لإعادة الإعداد" },
        { status: 409 }
      );
    }

    const secretBase32 = generateTotpSecret();
    const secretEnc = encryptTotpSecret(secretBase32);

    await prisma.user.update({
      where: { id: admin.id },
      data: {
        twoFactorSecretEnc: secretEnc,
        twoFactorEnabled: false,
      },
    });

    const otpauthUri = buildOtpAuthUri({
      email: admin.email,
      secretBase32,
      issuer: "MERSAL",
    });
    const qrSvgDataUrl = generateQrSvgDataUrl(otpauthUri);

    await recordAuditLog({
      actorId: admin.id,
      actorRole: admin.role,
      action: "ADMIN_2FA_SETUP_INITIATED",
      targetType: "User",
      targetId: admin.id,
      request,
    });

    return NextResponse.json({
      qrSvgDataUrl,
      manualKey: secretBase32,
      otpauthUri,
    });
  } catch {
    return NextResponse.json(
      { error: "تعذر بدء إعداد المصادقة الثنائية" },
      { status: 500 }
    );
  }
}
