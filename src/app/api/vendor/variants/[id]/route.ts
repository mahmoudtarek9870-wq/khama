import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { vendorVariantUpdateSchema } from "@/lib/validations";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== "VENDOR" || !user.vendor) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
    }

    const { id } = await context.params;
    const body = await request.json();
    const parsed = vendorVariantUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "قيمة المخزون غير صالحة" },
        { status: 400 }
      );
    }

    const variant = await prisma.productVariant.findUnique({
      where: { id },
      include: { product: { select: { vendorId: true } } },
    });

    if (!variant) {
      return NextResponse.json({ error: "المتغير غير موجود" }, { status: 404 });
    }
    if (variant.product.vendorId !== user.vendor.id) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
    }

    const updated = await prisma.productVariant.update({
      where: { id },
      data: {
        stockQuantity: parsed.data.stockQuantity,
        ...(parsed.data.priceOverride !== undefined
          ? { priceOverride: parsed.data.priceOverride }
          : {}),
      },
    });

    return NextResponse.json({ variant: updated });
  } catch {
    return NextResponse.json(
      { error: "تعذر تحديث المخزون" },
      { status: 500 }
    );
  }
}
