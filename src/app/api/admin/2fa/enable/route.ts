import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminSession, setSessionCookie } from "@/lib/auth";
import { assertSameOrigin, parseJsonBody } from "@/lib/http";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { adminTwoFactorEnableSchema } from "@/lib/validations";
import {
  decryptTotpSecret,
  generateBackupCodes,
  verifyTotpCode,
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
      key: `admin-2fa-enable:${auth.user.id}:${ip}`,
      limit: 10,
      windowMs: 15 * 60 * 1000,
    });
    if (limitCheck.response) return limitCheck.response;

    const json = await parseJsonBody(request);
    if (json.errorResponse) return json.errorResponse;

    const parsed = adminTwoFactorEnableSchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "الكود غير صالح" },
        { status: 400 }
      );
    }

    const admin = await prisma.user.findUnique({
      where: { id: auth.user.id },
      select: {
        id: true,
        role: true,
        isActive: true,
        twoFactorEnabled: true,
        twoFactorSecretEnc: true,
      },
    });

    if (!admin || !admin.isActive || !admin.twoFactorSecretEnc) {
      return NextResponse.json(
        { error: "يرجى بدء إعداد المصادقة الثنائية أولاً" },
        { status: 400 }
      );
    }
    if (admin.twoFactorEnabled) {
      return NextResponse.json(
        { error: "المصادقة الثنائية مفعّلة بالفعل" },
        { status: 409 }
      );
    }

    const secretBase32 = decryptTotpSecret(admin.twoFactorSecretEnc);
    if (!verifyTotpCode(secretBase32, parsed.data.code)) {
      return NextResponse.json(
        { error: "كود التحقق غير مطابق — تأكد من مزامنة وقت تطبيق المصادقة" },
        { status: 400 }
      );
    }

    const { plaintextCodes, hashesJson } = generateBackupCodes(8);

    const updated = await prisma.user.update({
      where: { id: admin.id },
      data: {
        twoFactorEnabled: true,
        twoFactorBackupCodesJson: hashesJson,
        tokenVersion: { increment: 1 },
      },
      select: { tokenVersion: true },
    });

    await setSessionCookie(admin.id, updated.tokenVersion);
    await recordAuditLog({
      actorId: admin.id,
      actorRole: admin.role,
      action: "ADMIN_2FA_ENABLED",
      targetType: "User",
      targetId: admin.id,
      request,
    });

    return NextResponse.json({
      ok: true,
      backupCodes: plaintextCodes,
    });
  } catch {
    return NextResponse.json(
      { error: "تعذر تفعيل المصادقة الثنائية" },
      { status: 500 }
    );
  }
}
