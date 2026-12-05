import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuthenticatedUser } from "@/lib/auth";
import { assertSameOrigin, parseJsonBody } from "@/lib/http";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { userPreferencesUpdateSchema } from "@/lib/validations";
import { recordAuditLog } from "@/lib/audit";

export async function PATCH(request: NextRequest) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const auth = await requireAuthenticatedUser(
      "يرجى تسجيل الدخول لحفظ تفضيل التسوق"
    );
    if (!auth.user) return auth.errorResponse;

    const ip = getClientIp(request);
    const rate = checkRateLimit({
      key: `prefs:${auth.user.id}:${ip}`,
      limit: 60,
      windowMs: 5 * 60 * 1000,
      message: "تم تجاوز حد تحديث التفضيلات مؤقتاً، يرجى المحاولة بعد قليل",
    });
    if (rate.response) return rate.response;

    const json = await parseJsonBody(request);
    if (json.errorResponse) return json.errorResponse;

    const parsed = userPreferencesUpdateSchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "قيمة تفضيل التسوق غير صالحة",
        },
        { status: 400 }
      );
    }

    const updated = await prisma.user.update({
      where: { id: auth.user.id },
      data: { shoppingPreference: parsed.data.shoppingPreference },
      select: { id: true, role: true, shoppingPreference: true },
    });

    await recordAuditLog({
      actorId: updated.id,
      actorRole: updated.role,
      action: "AUTH_UPDATE_PREFERENCES",
      targetType: "User",
      targetId: updated.id,
      request,
      metadata: { shoppingPreference: updated.shoppingPreference },
    });

    return NextResponse.json({
      ok: true,
      shoppingPreference: updated.shoppingPreference,
    });
  } catch {
    return NextResponse.json(
      { error: "تعذر حفظ تفضيل التسوق حالياً" },
      { status: 500 }
    );
  }
}
