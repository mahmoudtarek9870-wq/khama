import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  hashPassword,
  requireAuthenticatedUser,
  setSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import { assertSameOrigin, parseJsonBody } from "@/lib/http";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { changePasswordSchema } from "@/lib/validations";
import { recordAuditLog } from "@/lib/audit";

export async function POST(request: NextRequest) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const auth = await requireAuthenticatedUser();
    if (auth.errorResponse) return auth.errorResponse;

    const ip = getClientIp(request);
    const limitCheck = checkRateLimit({
      key: `change-pwd:${auth.user.id}:${ip}`,
      limit: 10,
      windowMs: 15 * 60 * 1000,
      message: "تم تجاوز الحد المسموح لتغيير كلمة المرور مؤقتاً. يرجى المحاولة لاحقاً",
    });
    if (limitCheck.response) return limitCheck.response;

    const json = await parseJsonBody(request);
    if (json.errorResponse) return json.errorResponse;

    const parsed = changePasswordSchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات كلمة المرور غير صالحة" },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: auth.user.id },
      select: {
        id: true,
        role: true,
        isActive: true,
        passwordHash: true,
      },
    });

    if (
      !user ||
      !user.isActive ||
      !verifyPassword(parsed.data.currentPassword, user.passwordHash)
    ) {
      return NextResponse.json(
        { error: "كلمة المرور الحالية غير صحيحة" },
        { status: 401 }
      );
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: hashPassword(parsed.data.newPassword),
        tokenVersion: { increment: 1 },
      },
      select: { tokenVersion: true },
    });

    await setSessionCookie(user.id, updated.tokenVersion);
    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: "AUTH_CHANGE_PASSWORD",
      targetType: "User",
      targetId: user.id,
      request,
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "تعذر تغيير كلمة المرور حالياً" },
      { status: 500 }
    );
  }
}
