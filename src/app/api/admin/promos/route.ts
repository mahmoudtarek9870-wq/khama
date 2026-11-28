import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { createPromoSchema } from "@/lib/validations";

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== "ADMIN") {
      return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
    }

    const body = await request.json();
    const parsed = createPromoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات كود الخصم غير صالحة" },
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
        isActive: true,
      },
      include: {
        vendor: { select: { id: true, storeName: true, slug: true } },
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
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== "ADMIN") {
      return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
    }

    const body = await request.json();
    const parsed = toggleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "بيانات غير صالحة" }, { status: 400 });
    }

    const promo = await prisma.promoCode.update({
      where: { id: parsed.data.id },
      data: { isActive: parsed.data.isActive },
    });

    return NextResponse.json({ promo });
  } catch {
    return NextResponse.json(
      { error: "تعذر تحديث حالة كود الخصم" },
      { status: 500 }
    );
  }
}
