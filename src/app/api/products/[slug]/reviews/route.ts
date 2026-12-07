import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuthenticatedUser } from "@/lib/auth";
import { assertSameOrigin, parseJsonBody } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";
import { decodeRouteSlug, isSafeRouteSlug } from "@/lib/slugs";
import { createReviewSchema } from "@/lib/validations";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const auth = await requireAuthenticatedUser(
      "يرجى تسجيل الدخول لإضافة تقييم"
    );
    if (!auth.user) return auth.errorResponse;
    const user = auth.user;

    const reviewLimit = checkRateLimit({
      key: `review:${user.id}`,
      limit: 15,
      windowMs: 15 * 60 * 1000,
      message: "تم تجاوز الحد المسموح لإرسال التقييمات مؤقتاً",
    });
    if (reviewLimit.response) return reviewLimit.response;

    const { slug: rawSlug } = await context.params;
    const slug = decodeRouteSlug(rawSlug);
    if (!isSafeRouteSlug(slug)) {
      return NextResponse.json(
        { error: "المنتج غير موجود" },
        { status: 404 }
      );
    }
    const product = await prisma.product.findUnique({
      where: { slug },
      select: { id: true, isActive: true },
    });

    if (!product || !product.isActive) {
      return NextResponse.json(
        { error: "المنتج غير موجود" },
        { status: 404 }
      );
    }

    const json = await parseJsonBody(request);
    if (json.errorResponse) return json.errorResponse;

    const parsed = createReviewSchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات التقييم غير صالحة" },
        { status: 400 }
      );
    }

    const review = await prisma.review.create({
      data: {
        productId: product.id,
        customerId: user.id,
        rating: parsed.data.rating,
        fitFeedback: parsed.data.fitFeedback,
        comment: parsed.data.comment,
        imageUrl: parsed.data.imageUrl ?? null,
      },
      include: {
        customer: { select: { id: true, name: true } },
      },
    });

    return NextResponse.json({ review }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "تعذر حفظ التقييم" },
      { status: 500 }
    );
  }
}
