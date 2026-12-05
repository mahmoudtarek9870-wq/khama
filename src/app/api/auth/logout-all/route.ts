import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { clearSessionCookie, requireAuthenticatedUser } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/http";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { recordAuditLog } from "@/lib/audit";

export async function POST(request: NextRequest) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const auth = await requireAuthenticatedUser();
    if (auth.errorResponse) return auth.errorResponse;

    const ip = getClientIp(request);
    const limitCheck = checkRateLimit({
      key: `logout-all:${auth.user.id}:${ip}`,
      limit: 20,
      windowMs: 15 * 60 * 1000,
      message: "تم تجاوز عدد طلبات إنهاء الجلسات مؤقتاً. يرجى المحاولة لاحقاً",
    });
    if (limitCheck.response) return limitCheck.response;

    await prisma.user.update({
      where: { id: auth.user.id },
      data: { tokenVersion: { increment: 1 } },
    });

    await clearSessionCookie();
    await recordAuditLog({
      actorId: auth.user.id,
      actorRole: auth.user.role,
      action: "AUTH_LOGOUT_ALL",
      targetType: "User",
      targetId: auth.user.id,
      request,
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "تعذر إنهاء الجلسات حالياً" },
      { status: 500 }
    );
  }
}
