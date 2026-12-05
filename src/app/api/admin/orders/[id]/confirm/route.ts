import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/http";
import { TelegramService } from "@/lib/telegram";
import { recordAuditLog } from "@/lib/audit";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const auth = await requireAdminSession();
    if (!auth.user) return auth.errorResponse;

    const { id } = await context.params;
    const existing = await prisma.order.findUnique({
      where: { id },
      include: { vendorOrders: { select: { id: true, status: true } } },
    });

    if (!existing) {
      return NextResponse.json({ error: "الطلب غير موجود" }, { status: 404 });
    }

    if (existing.status !== "PENDING_CONFIRMATION") {
      return NextResponse.json(
        { error: "تم تأكيد هذا الطلب أو إغلاقه بالفعل" },
        { status: 400 }
      );
    }

    if (
      (existing.paymentMethod === "INSTAPAY" ||
        existing.paymentMethod === "VODAFONE_CASH") &&
      existing.paymentVerificationStatus !== "APPROVED"
    ) {
      return NextResponse.json(
        {
          error:
            "يجب تأكيد إيصال التحويل البنكي / المحفظة أولاً قبل إرسال الطلب للتجار",
        },
        { status: 400 }
      );
    }

    const confirmedOrder = await prisma.$transaction(async (tx) => {
      const now = new Date();
      const updatedOrder = await tx.order.update({
        where: { id: existing.id },
        data: {
          status: "CONFIRMED",
          confirmedAt: now,
        },
      });

      await tx.vendorOrder.updateMany({
        where: {
          orderId: existing.id,
          status: "PENDING_CONFIRMATION",
        },
        data: {
          status: "CONFIRMED",
        },
      });

      return updatedOrder;
    });

    // Resilient non-blocking Telegram notification AFTER DB commit
    let telegramResults: Awaited<
      ReturnType<typeof TelegramService.notifyVendorsForOrder>
    > = [];
    try {
      telegramResults = await TelegramService.notifyVendorsForOrder(
        confirmedOrder.id
      );
    } catch (err) {
      console.error("[Confirm Order] Telegram notification error:", err);
    }

    await recordAuditLog({
      actorId: auth.user.id,
      actorRole: auth.user.role,
      action: "ADMIN_ORDER_CONFIRM",
      targetType: "Order",
      targetId: confirmedOrder.id,
      request,
      metadata: { orderNumber: confirmedOrder.orderNumber },
    });

    return NextResponse.json({
      order: confirmedOrder,
      telegramResults,
    });
  } catch {
    return NextResponse.json(
      { error: "تعذر تأكيد الطلب حالياً" },
      { status: 500 }
    );
  }
}
