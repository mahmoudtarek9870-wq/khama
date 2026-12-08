import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireVendorSession } from "@/lib/auth";
import { roundMoney } from "@/lib/constants";
import { assertSameOrigin, parseJsonBody } from "@/lib/http";
import { formatOutfitDTO, OUTFIT_QUERY_INCLUDE } from "@/lib/outfits";
import { revalidateStorefrontPaths } from "@/lib/revalidate-storefront";
import { vendorOutfitUpdateSchema } from "@/lib/validations";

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
    const existing = await prisma.outfit.findUnique({
      where: { id },
      include: {
        items: {
          include: {
            product: { select: { id: true, vendorId: true, isActive: true, basePrice: true } },
          },
        },
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "الطقم غير موجود" }, { status: 404 });
    }
    if (existing.vendorId !== auth.vendor.id) {
      return NextResponse.json({ error: "هذا الطقم لا يخص متجرك" }, { status: 403 });
    }

    const json = await parseJsonBody(request);
    if (json.errorResponse) return json.errorResponse;
    const parsed = vendorOutfitUpdateSchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات التحديث غير صالحة" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    let effectiveIndividualSum = roundMoney(
      existing.items
        .filter((i) => i.product.isActive && i.product.vendorId === auth.vendor.id)
        .reduce((sum, i) => sum + i.product.basePrice, 0)
    );
    let activeCount = existing.items.filter(
      (i) => i.product.isActive && i.product.vendorId === auth.vendor.id
    ).length;

    if (data.productIds) {
      const ownedActiveProducts = await prisma.product.findMany({
        where: {
          id: { in: data.productIds },
          vendorId: auth.vendor.id,
          isActive: true,
        },
        select: { id: true, basePrice: true },
      });

      if (ownedActiveProducts.length !== data.productIds.length) {
        return NextResponse.json(
          { error: "جميع القطع المختارة يجب أن تكون نشطة وتابعة لمتجرك فقط" },
          { status: 400 }
        );
      }

      effectiveIndividualSum = roundMoney(
        ownedActiveProducts.reduce((sum, p) => sum + p.basePrice, 0)
      );
      activeCount = ownedActiveProducts.length;
    }

    if (data.isActive === true && activeCount < 2) {
      return NextResponse.json(
        { error: "لا يمكن تفعيل طقم يحتوي على أقل من قطعتين نشطتين" },
        { status: 400 }
      );
    }

    const nextBundlePrice =
      data.bundlePrice !== undefined
        ? roundMoney(data.bundlePrice)
        : roundMoney(existing.bundlePrice);

    if (nextBundlePrice <= 0 || nextBundlePrice > effectiveIndividualSum) {
      return NextResponse.json(
        {
          error: `سعر الطقم يجب أن يكون أكبر من صفر وألا يتجاوز مجموع القطع (${effectiveIndividualSum} ج.م)`,
        },
        { status: 400 }
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (data.productIds) {
        await tx.outfitItem.deleteMany({ where: { outfitId: id } });
        await tx.outfitItem.createMany({
          data: data.productIds.map((productId, idx) => ({
            outfitId: id,
            productId,
            sortOrder: idx,
          })),
        });
      }

      return tx.outfit.update({
        where: { id },
        data: {
          ...(data.title !== undefined ? { title: data.title } : {}),
          ...(data.titleEn !== undefined ? { titleEn: data.titleEn } : {}),
          ...(data.description !== undefined
            ? { description: data.description }
            : {}),
          ...(data.descriptionEn !== undefined
            ? { descriptionEn: data.descriptionEn }
            : {}),
          ...(data.gender !== undefined ? { gender: data.gender } : {}),
          ...(data.imageUrl !== undefined ? { imageUrl: data.imageUrl } : {}),
          ...(data.bundlePrice !== undefined
            ? { bundlePrice: nextBundlePrice }
            : {}),
          ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
        },
        include: OUTFIT_QUERY_INCLUDE,
      });
    });

    revalidateStorefrontPaths({
      vendorSlugs: [auth.vendor.slug],
      outfitSlugs: [updated.slug],
    });

    return NextResponse.json({ outfit: formatOutfitDTO(updated) });
  } catch {
    return NextResponse.json(
      { error: "تعذر تحديث بيانات الطقم" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const auth = await requireVendorSession();
    if (!auth.user) return auth.errorResponse;

    const { id } = await context.params;
    const existing = await prisma.outfit.findUnique({
      where: { id },
      select: { id: true, vendorId: true, slug: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "الطقم غير موجود" }, { status: 404 });
    }
    if (existing.vendorId !== auth.vendor.id) {
      return NextResponse.json({ error: "هذا الطقم لا يخص متجرك" }, { status: 403 });
    }

    // Deletes ONLY Outfit and cascading OutfitItem rows; underlying Products stay untouched
    await prisma.outfit.delete({ where: { id } });

    revalidateStorefrontPaths({
      vendorSlugs: [auth.vendor.slug],
      outfitSlugs: [existing.slug],
    });

    return NextResponse.json({ deleted: true, id });
  } catch {
    return NextResponse.json(
      { error: "تعذر حذف الطقم" },
      { status: 500 }
    );
  }
}
