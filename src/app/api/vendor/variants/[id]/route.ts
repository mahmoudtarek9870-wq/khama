import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireVendorSession } from "@/lib/auth";
import { assertSameOrigin, parseJsonBody } from "@/lib/http";
import { revalidateStorefrontPaths } from "@/lib/revalidate-storefront";
import { vendorVariantUpdateSchema } from "@/lib/validations";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const auth = await requireVendorSession();
    if (!auth.user) return auth.errorResponse;

    const { id } = await context.params;
    const json = await parseJsonBody(request);
    if (json.errorResponse) return json.errorResponse;
    const parsed = vendorVariantUpdateSchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "قيمة المخزون غير صالحة" },
        { status: 400 }
      );
    }

    const variant = await prisma.productVariant.findUnique({
      where: { id },
      include: {
        product: {
          select: {
            vendorId: true,
            slug: true,
            vendor: { select: { slug: true } },
          },
        },
      },
    });

    if (!variant) {
      return NextResponse.json({ error: "المتغير غير موجود" }, { status: 404 });
    }
    if (variant.product.vendorId !== auth.vendor.id) {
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

    revalidateStorefrontPaths({
      productSlugs: [variant.product.slug],
      vendorSlugs: [variant.product.vendor.slug],
    });

    return NextResponse.json({ variant: updated });
  } catch {
    return NextResponse.json(
      { error: "تعذر تحديث المخزون" },
      { status: 500 }
    );
  }
}
