import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/auth";
import { assertSameOrigin, parseJsonBody } from "@/lib/http";
import { createPromoSchema } from "@/lib/validations";
import { recordAuditLog } from "@/lib/audit";

export async function POST(request: NextRequest) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const auth = await requireAdminSession();
    if (!auth.user) return auth.errorResponse;

    const json = await parseJsonBody(request);
    if (json.errorResponse) return json.errorResponse;
    const parsed = createPromoSchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات كود الخصم غير صالحة" },
        { status: 400 }
      );
    }

    if (
      parsed.data.discountType === "PERCENT" &&
      parsed.data.discountValue > 100
    ) {
      return NextResponse.json(
        { error: "نسبة الخصم لا يمكن أن تتجاوز 100%" },
        { status: 400 }
      );
    }

    const existing = await prisma.promoCode.findUnique({
      where: { code: parsed.data.code },
    });
    if (existing) {
      return NextResponse.json(
        { error: "هذا الكود موجود بالفعل" },
        { status: 409 }
      );
    }

    const promo = await prisma.promoCode.create({
      data: {
        code: parsed.data.code,
        vendorId: parsed.data.vendorId || null,
        discountType: parsed.data.discountType,
        discountValue: parsed.data.discountValue,
        minOrderValue: parsed.data.minOrderValue,
        maxUses: parsed.data.maxUses ?? null,
        isActive: true,
      },
      include: {
        vendor: { select: { id: true, storeName: true, slug: true } },
      },
    });

    await recordAuditLog({
      actorId: auth.user.id,
      actorRole: auth.user.role,
      action: "ADMIN_PROMO_CREATE",
      targetType: "PromoCode",
      targetId: promo.id,
      request,
      metadata: {
        code: promo.code,
        discountType: promo.discountType,
        discountValue: promo.discountValue,
        maxUses: promo.maxUses,
      },
    });

    return NextResponse.json({ promo }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "تعذر إنشاء كود الخصم" },
      { status: 500 }
    );
  }
}

const toggleSchema = z.object({
  id: z.string().min(1),
  isActive: z.boolean(),
});

export async function PATCH(request: NextRequest) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const auth = await requireAdminSession();
    if (!auth.user) return auth.errorResponse;

    const json = await parseJsonBody(request);
    if (json.errorResponse) return json.errorResponse;
    const parsed = toggleSchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json({ error: "بيانات غير صالحة" }, { status: 400 });
    }

    const promo = await prisma.promoCode.update({
      where: { id: parsed.data.id },
      data: { isActive: parsed.data.isActive },
    });

    await recordAuditLog({
      actorId: auth.user.id,
      actorRole: auth.user.role,
      action: "ADMIN_PROMO_TOGGLE",
      targetType: "PromoCode",
      targetId: promo.id,
      request,
      metadata: { code: promo.code, isActive: promo.isActive },
    });

    return NextResponse.json({ promo });
  } catch {
    return NextResponse.json(
      { error: "تعذر تحديث حالة كود الخصم" },
      { status: 500 }
    );
  }
}
