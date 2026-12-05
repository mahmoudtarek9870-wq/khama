import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  requireAdminSession,
  setSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import { assertSameOrigin, parseJsonBody } from "@/lib/http";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { adminTwoFactorDisableSchema } from "@/lib/validations";
import {
  consumeBackupCode,
  decryptTotpSecret,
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
      key: `admin-2fa-disable:${auth.user.id}:${ip}`,
      limit: 10,
      windowMs: 15 * 60 * 1000,
    });
    if (limitCheck.response) return limitCheck.response;

    const json = await parseJsonBody(request);
    if (json.errorResponse) return json.errorResponse;

    const parsed = adminTwoFactorDisableSchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات التعطيل غير صالحة" },
        { status: 400 }
      );
    }

    const admin = await prisma.user.findUnique({
      where: { id: auth.user.id },
      select: {
        id: true,
        role: true,
        isActive: true,
        passwordHash: true,
        twoFactorEnabled: true,
        twoFactorSecretEnc: true,
        twoFactorBackupCodesJson: true,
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

    if (!admin.twoFactorEnabled || !admin.twoFactorSecretEnc) {
      return NextResponse.json(
        { error: "المصادقة الثنائية غير مفعّلة لهذا الحساب" },
        { status: 400 }
      );
    }

    const secretBase32 = decryptTotpSecret(admin.twoFactorSecretEnc);
    const validTotp = verifyTotpCode(secretBase32, parsed.data.code);
    const validBackup = validTotp
      ? false
      : consumeBackupCode(parsed.data.code, admin.twoFactorBackupCodesJson).valid;

    if (!validTotp && !validBackup) {
      return NextResponse.json(
        { error: "كود التحقق الثنائي أو رمز الاسترداد غير صحيح" },
        { status: 401 }
      );
    }

    const updated = await prisma.user.update({
      where: { id: admin.id },
      data: {
        twoFactorEnabled: false,
        twoFactorSecretEnc: null,
        twoFactorBackupCodesJson: null,
        tokenVersion: { increment: 1 },
      },
      select: { tokenVersion: true },
    });

    await setSessionCookie(admin.id, updated.tokenVersion);
    await recordAuditLog({
      actorId: admin.id,
      actorRole: admin.role,
      action: "ADMIN_2FA_DISABLED",
      targetType: "User",
      targetId: admin.id,
      request,
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "تعذر تعطيل المصادقة الثنائية" },
      { status: 500 }
    );
  }
}
