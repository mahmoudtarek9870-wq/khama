import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireVendorSession } from "@/lib/auth";
import { assertSameOrigin, parseJsonBody } from "@/lib/http";
import { createPromoSchema } from "@/lib/validations";

export async function POST(request: NextRequest) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const auth = await requireVendorSession();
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
      parsed.data.discountValue > 80
    ) {
      return NextResponse.json(
        { error: "نسبة الخصم لا يمكن أن تتجاوز 80%" },
        { status: 400 }
      );
    }

    const existing = await prisma.promoCode.findUnique({
      where: { code: parsed.data.code },
    });
    if (existing) {
      return NextResponse.json(
        { error: "هذا الكود مستخدم بالفعل، اختر كوداً آخر" },
        { status: 409 }
      );
    }

    const promo = await prisma.promoCode.create({
      data: {
        code: parsed.data.code,
        vendorId: auth.vendor.id,
        discountType: parsed.data.discountType,
        discountValue: parsed.data.discountValue,
        minOrderValue: parsed.data.minOrderValue,
        maxUses: parsed.data.maxUses ?? null,
        isActive: true,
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

const togglePromoSchema = z.object({
  id: z.string().min(1),
  isActive: z.boolean(),
});

export async function PATCH(request: NextRequest) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const auth = await requireVendorSession();
    if (!auth.user) return auth.errorResponse;

    const json = await parseJsonBody(request);
    if (json.errorResponse) return json.errorResponse;
    const parsed = togglePromoSchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json({ error: "بيانات غير صالحة" }, { status: 400 });
    }

    const existing = await prisma.promoCode.findUnique({
      where: { id: parsed.data.id },
    });
    if (!existing) {
      return NextResponse.json({ error: "كود الخصم غير موجود" }, { status: 404 });
    }
    if (existing.vendorId !== auth.vendor.id) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
    }

    const promo = await prisma.promoCode.update({
      where: { id: parsed.data.id },
      data: { isActive: parsed.data.isActive },
    });

    return NextResponse.json({ promo });
  } catch {
    return NextResponse.json(
      { error: "تعذر تحديث حالة الكود" },
      { status: 500 }
    );
  }
}
