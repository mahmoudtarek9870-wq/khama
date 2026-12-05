import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuthenticatedUser } from "@/lib/auth";
import { assertSameOrigin, parseJsonBody } from "@/lib/http";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { recordAuditLog } from "@/lib/audit";

const profileUpdateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "الاسم يجب أن لا يقل عن حرفين")
    .max(80, "الاسم طويل جداً"),
});

export async function PATCH(request: NextRequest) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const auth = await requireAuthenticatedUser(
      "يرجى تسجيل الدخول لتحديث بيانات الحساب"
    );
    if (!auth.user) return auth.errorResponse;

    const ip = getClientIp(request);
    const rate = checkRateLimit({
      key: `profile:${auth.user.id}:${ip}`,
      limit: 30,
      windowMs: 5 * 60 * 1000,
      message: "تم تجاوز حد تحديث البيانات مؤقتاً، يرجى المحاولة بعد قليل",
    });
    if (rate.response) return rate.response;

    const json = await parseJsonBody(request);
    if (json.errorResponse) return json.errorResponse;

    const parsed = profileUpdateSchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message ?? "الاسم غير صالح",
        },
        { status: 400 }
      );
    }

    const updated = await prisma.user.update({
      where: { id: auth.user.id },
      data: { name: parsed.data.name },
      select: { id: true, role: true, name: true },
    });

    await recordAuditLog({
      actorId: updated.id,
      actorRole: updated.role,
      action: "AUTH_UPDATE_PROFILE",
      targetType: "User",
      targetId: updated.id,
      request,
      metadata: { nameUpdated: true },
    });

    return NextResponse.json({
      ok: true,
      name: updated.name,
    });
  } catch {
    return NextResponse.json(
      { error: "تعذر تحديث بيانات الحساب حالياً" },
      { status: 500 }
    );
  }
}
