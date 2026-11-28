import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { createReviewSchema } from "@/lib/validations";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "يرجى تسجيل الدخول لإضافة تقييم" },
        { status: 401 }
      );
    }

    const { slug } = await context.params;
    const product = await prisma.product.findUnique({
      where: { slug },
      select: { id: true },
    });

    if (!product) {
      return NextResponse.json(
        { error: "المنتج غير موجود" },
        { status: 404 }
      );
    }

    const body = await request.json();
    const parsed = createReviewSchema.safeParse(body);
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
