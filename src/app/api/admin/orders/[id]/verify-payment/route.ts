import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { adminVerifyPaymentSchema } from "@/lib/validations";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== "ADMIN") {
      return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
    }

    const { id } = await context.params;
    const body = await request.json();
    const parsed = adminVerifyPaymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات التحقق غير صالحة" },
        { status: 400 }
      );
    }

    const order = await prisma.order.findUnique({ where: { id } });
    if (!order) {
      return NextResponse.json({ error: "الطلب غير موجود" }, { status: 404 });
    }

    if (
      order.paymentMethod !== "INSTAPAY" &&
      order.paymentMethod !== "VODAFONE_CASH"
    ) {
      return NextResponse.json(
        { error: "هذا الطلب لا يتطلب مراجعة إيصال تحويل" },
        { status: 400 }
      );
    }

    if (parsed.data.decision === "REJECT") {
      const reason = parsed.data.rejectionReason?.trim();
      if (!reason || reason.length < 3) {
        return NextResponse.json(
          { error: "يرجى كتابة سبب رفض التحويل" },
          { status: 400 }
        );
      }

      const updated = await prisma.order.update({
        where: { id },
        data: {
          paymentVerificationStatus: "REJECTED",
          paymentRejectionReason: reason,
          paymentStatus: "FAILED",
        },
      });
      return NextResponse.json({ order: updated });
    }

    const updated = await prisma.order.update({
      where: { id },
      data: {
        paymentVerificationStatus: "APPROVED",
        paymentRejectionReason: null,
        paymentStatus: order.paymentScope === "FULL" ? "PAID" : "PENDING",
      },
    });

    return NextResponse.json({ order: updated });
  } catch {
    return NextResponse.json(
      { error: "تعذر تحديث حالة التحقق من الدفع" },
      { status: 500 }
    );
  }
}
