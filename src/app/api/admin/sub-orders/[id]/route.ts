import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { adminSubOrderUpdateSchema } from "@/lib/validations";
import {
  postDeliveryLedgerEntry,
  restoreSubOrderStock,
  syncParentOrderStatus,
} from "@/lib/ledger";
import { roundMoney } from "@/lib/constants";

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
    const parsed = adminSubOrderUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات الشحنة غير صالحة" },
        { status: 400 }
      );
    }

    const input = parsed.data;

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.vendorOrder.findUnique({
        where: { id },
        include: { order: true, vendor: true },
      });
      if (!existing) {
        throw new Error("الشحنة غير موجودة");
      }

      if (
        existing.status === "PENDING_CONFIRMATION" &&
        input.status !== "CANCELLED"
      ) {
        throw new Error(
          "لا يمكن شحن أو معالجة طلب بانتظار التأكيد — قم بتأكيد الطلب الأم أولاً"
        );
      }

      const nextCourier =
        input.courierName !== undefined
          ? input.courierName
          : existing.courierName;
      const nextTracking =
        input.trackingNumber !== undefined
          ? input.trackingNumber?.trim() || null
          : existing.trackingNumber;

      if (input.status === "SHIPPED") {
        if (!nextCourier) {
          throw new Error("يرجى تحديد شركة الشحن قبل تحويل الحالة إلى تم الشحن");
        }
        if (!nextTracking) {
          throw new Error("يرجى إدخال رقم بوليصة الشحن (AWB)");
        }
      }

      const now = new Date();
      const updated = await tx.vendorOrder.update({
        where: { id: existing.id },
        data: {
          status: input.status,
          ...(input.courierName !== undefined
            ? { courierName: input.courierName }
            : {}),
          ...(input.trackingNumber !== undefined
            ? { trackingNumber: nextTracking }
            : {}),
          ...(input.actualShippingCost !== undefined
            ? { actualShippingCost: input.actualShippingCost }
            : {}),
          ...(input.codCollectedAmount !== undefined
            ? { codCollectedAmount: input.codCollectedAmount }
            : {}),
          ...(input.status === "READY_FOR_PICKUP" && !existing.readyAt
            ? { readyAt: now }
            : {}),
          ...(input.status === "SHIPPED" && !existing.shippedAt
            ? { shippedAt: now }
            : {}),
          ...(input.status === "DELIVERED" && !existing.deliveredAt
            ? { deliveredAt: now }
            : {}),
        },
      });

      let ledgerEntry = null;
      if (input.status === "DELIVERED") {
        ledgerEntry = await postDeliveryLedgerEntry(tx, existing.id);
      } else if (input.status === "CANCELLED" || input.status === "RETURNED") {
        await restoreSubOrderStock(tx, existing.id);

        // If previously DELIVERED and an UNSETTLED ledger entry exists, record an adjustment
        if (input.status === "RETURNED") {
          const deliveryEntry = await tx.vendorLedgerEntry.findUnique({
            where: {
              vendorOrderId_entryType: {
                vendorOrderId: existing.id,
                entryType: "ORDER_DELIVERY",
              },
            },
          });
          if (deliveryEntry && deliveryEntry.status === "UNSETTLED") {
            const existingAdj = await tx.vendorLedgerEntry.findUnique({
              where: {
                vendorOrderId_entryType: {
                  vendorOrderId: existing.id,
                  entryType: "ADJUSTMENT",
                },
              },
            });
            if (!existingAdj) {
              await tx.vendorLedgerEntry.create({
                data: {
                  vendorId: existing.vendorId,
                  vendorOrderId: existing.id,
                  entryType: "ADJUSTMENT",
                  grossAmount: roundMoney(-deliveryEntry.grossAmount),
                  commissionRate: deliveryEntry.commissionRate,
                  commissionAmount: roundMoney(-deliveryEntry.commissionAmount),
                  deductions: 0,
                  netPayable: roundMoney(-deliveryEntry.netPayable),
                  status: "UNSETTLED",
                  notes: `تسوية مرتجع بعد التسليم — طلب ${existing.order.orderNumber}`,
                },
              });
            }
          }
        }
      }

      await syncParentOrderStatus(tx, existing.orderId);

      return { vendorOrder: updated, ledgerEntry };
    });

    return NextResponse.json(result);
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "تعذر تحديث حالة الشحنة";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
