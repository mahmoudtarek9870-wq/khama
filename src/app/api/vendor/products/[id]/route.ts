import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireVendorSession } from "@/lib/auth";
import { assertSameOrigin, parseJsonBody } from "@/lib/http";
import { revalidateStorefrontPaths } from "@/lib/revalidate-storefront";
import { productGenderSchema } from "@/lib/validations";
import { assertVendorCanPublish } from "@/lib/vendor-onboarding";

const updateProductSchema = z.object({
  isActive: z.boolean().optional(),
  cutType: z.enum(["SLIM", "REGULAR", "OVERSIZED"]).optional(),
  gender: productGenderSchema.optional(),
  title: z.string().trim().min(3).max(160).optional(),
  categoryId: z.string().trim().min(1).optional(),
  titleEn: z
    .string()
    .max(160)
    .optional()
    .nullable()
    .transform((v) => {
      if (v === undefined) return undefined;
      const trimmed = v?.trim();
      return trimmed && trimmed.length > 0 ? trimmed : null;
    }),
  description: z.string().trim().min(10).max(2000).optional(),
  descriptionEn: z
    .string()
    .max(2000)
    .optional()
    .nullable()
    .transform((v) => {
      if (v === undefined) return undefined;
      const trimmed = v?.trim();
      return trimmed && trimmed.length > 0 ? trimmed : null;
    }),
});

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
    const parsed = updateProductSchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json({ error: "بيانات غير صالحة" }, { status: 400 });
    }

    const product = await prisma.product.findUnique({
      where: { id },
      include: { vendor: { select: { slug: true } } },
    });
    if (!product) {
      return NextResponse.json({ error: "المنتج غير موجود" }, { status: 404 });
    }
    if (product.vendorId !== auth.vendor.id) {
      return NextResponse.json({ error: "غير مصرح بتعديل هذا المنتج" }, { status: 403 });
    }

    if (parsed.data.isActive === true) {
      const onboardingGateError = await assertVendorCanPublish(auth.vendor.id);
      if (onboardingGateError) return onboardingGateError;
    }

    if (parsed.data.categoryId !== undefined) {
      const category = await prisma.category.findUnique({
        where: { id: parsed.data.categoryId },
        select: { id: true },
      });
      if (!category) {
        return NextResponse.json(
          { error: "القسم المحدد غير موجود" },
          { status: 400 }
        );
      }
    }

    let nextSizeChartJson: string | undefined;
    if (parsed.data.cutType) {
      try {
        const parsedChart = JSON.parse(product.sizeChartJson) as unknown;
        if (
          parsedChart &&
          typeof parsedChart === "object" &&
          !Array.isArray(parsedChart)
        ) {
          nextSizeChartJson = JSON.stringify({
            ...(parsedChart as Record<string, unknown>),
            cutType: parsed.data.cutType,
          });
        } else {
          throw new Error("Invalid sizeChartJson object");
        }
      } catch {
        nextSizeChartJson = JSON.stringify({
          cutType: parsed.data.cutType,
          unit: "سم",
          headers: ["المقاس", "عرض الصدر", "الطول"],
          rows: [
            ["S", "108", "68"],
            ["M", "114", "71"],
            ["L", "120", "74"],
            ["XL", "126", "77"],
          ],
        });
      }
    }

    const updated = await prisma.product.update({
      where: { id },
      data: {
        ...(parsed.data.isActive !== undefined
          ? { isActive: parsed.data.isActive }
          : {}),
        ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}),
        ...(parsed.data.categoryId !== undefined
          ? { categoryId: parsed.data.categoryId }
          : {}),
        ...(parsed.data.titleEn !== undefined
          ? { titleEn: parsed.data.titleEn }
          : {}),
        ...(parsed.data.gender !== undefined
          ? { gender: parsed.data.gender }
          : {}),
        ...(parsed.data.description !== undefined
          ? { description: parsed.data.description }
          : {}),
        ...(parsed.data.descriptionEn !== undefined
          ? { descriptionEn: parsed.data.descriptionEn }
          : {}),
        ...(nextSizeChartJson !== undefined
          ? { sizeChartJson: nextSizeChartJson }
          : {}),
      },
    });

    revalidateStorefrontPaths({
      productSlugs: [updated.slug],
      vendorSlugs: [product.vendor.slug],
    });

    return NextResponse.json({ product: updated });
  } catch {
    return NextResponse.json(
      { error: "تعذر تحديث بيانات المنتج" },
      { status: 500 }
    );
  }
}
