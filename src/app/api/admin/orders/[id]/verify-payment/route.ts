import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/auth";
import { assertSameOrigin, parseJsonBody } from "@/lib/http";
import { adminVerifyPaymentSchema } from "@/lib/validations";
import { recordAuditLog } from "@/lib/audit";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const auth = await requireAdminSession();
    if (!auth.user) return auth.errorResponse;

    const { id } = await context.params;
    const json = await parseJsonBody(request);
    if (json.errorResponse) return json.errorResponse;
    const parsed = adminVerifyPaymentSchema.safeParse(json.body);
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
      await recordAuditLog({
        actorId: auth.user.id,
        actorRole: auth.user.role,
        action: "ADMIN_PAYMENT_VERIFY",
        targetType: "Order",
        targetId: updated.id,
        request,
        metadata: { decision: "REJECT", orderNumber: updated.orderNumber },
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

    await recordAuditLog({
      actorId: auth.user.id,
      actorRole: auth.user.role,
      action: "ADMIN_PAYMENT_VERIFY",
      targetType: "Order",
      targetId: updated.id,
      request,
      metadata: { decision: "APPROVE", orderNumber: updated.orderNumber },
    });

    return NextResponse.json({ order: updated });
  } catch {
    return NextResponse.json(
      { error: "تعذر تحديث حالة التحقق من الدفع" },
      { status: 500 }
    );
  }
}
