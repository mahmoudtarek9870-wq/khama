import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { TelegramService } from "@/lib/telegram";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== "ADMIN") {
      return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
    }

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
