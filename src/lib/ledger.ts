import { Prisma } from "@prisma/client";
import { roundMoney } from "./constants";

/**
 * Idempotently posts a VendorLedgerEntry inside a transaction when a sub-order is DELIVERED.
 * Protected by unique(vendorOrderId, entryType).
 */
export async function postDeliveryLedgerEntry(
  tx: Prisma.TransactionClient,
  vendorOrderId: string
) {
  const existing = await tx.vendorLedgerEntry.findUnique({
    where: {
      vendorOrderId_entryType: {
        vendorOrderId,
        entryType: "ORDER_DELIVERY",
      },
    },
  });
  if (existing) {
    return existing;
  }

  const vo = await tx.vendorOrder.findUnique({
    where: { id: vendorOrderId },
    include: {
      vendor: { select: { commissionRate: true } },
      order: { select: { orderNumber: true } },
    },
  });
  if (!vo) {
    throw new Error("الطلب الفرعي غير موجود");
  }
  if (vo.status !== "DELIVERED") {
    throw new Error("لا يمكن تسجيل قيد مالي قبل تسليم الشحنة");
  }

  const grossAmount = roundMoney(vo.subtotal);
  // Use the rate snapshotted at checkout when subtotal > 0, falling back to vendor commissionRate
  const snapshotRate =
    grossAmount > 0
      ? roundMoney((vo.commissionAmount / grossAmount) * 100)
      : vo.vendor.commissionRate;
  const commissionAmount = roundMoney(grossAmount * (snapshotRate / 100));
  const deductions = 0;
  const netPayable = roundMoney(grossAmount - commissionAmount - deductions);

  try {
    return await tx.vendorLedgerEntry.create({
      data: {
        vendorId: vo.vendorId,
        vendorOrderId: vo.id,
        entryType: "ORDER_DELIVERY",
        grossAmount,
        commissionRate: snapshotRate,
        commissionAmount,
        deductions,
        netPayable,
        status: "UNSETTLED",
        notes: `مستحق تسليم طلب ${vo.order.orderNumber}`,
      },
    });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      const retry = await tx.vendorLedgerEntry.findUnique({
        where: {
          vendorOrderId_entryType: {
            vendorOrderId,
            entryType: "ORDER_DELIVERY",
          },
        },
      });
      if (retry) return retry;
    }
    throw err;
  }
}

/**
 * Safely restores stock once per sub-order inside a DB transaction on CANCELLED or RETURNED.
 */
export async function restoreSubOrderStock(
  tx: Prisma.TransactionClient,
  vendorOrderId: string
) {
  const vo = await tx.vendorOrder.findUnique({
    where: { id: vendorOrderId },
    include: { items: true },
  });
  if (!vo || vo.stockRestored) return false;

  for (const item of vo.items) {
    await tx.productVariant.update({
      where: { id: item.variantId },
      data: {
        stockQuantity: { increment: item.quantity },
      },
    });
  }

  await tx.vendorOrder.update({
    where: { id: vo.id },
    data: { stockRestored: true },
  });

  return true;
}

/**
 * Syncs parent Order.status (and COD paymentStatus when all finished) after child Sub-Order changes.
 */
export async function syncParentOrderStatus(
  tx: Prisma.TransactionClient,
  orderId: string
) {
  const order = await tx.order.findUnique({
    where: { id: orderId },
    include: {
      vendorOrders: { select: { status: true } },
    },
  });
  if (!order || order.vendorOrders.length === 0) return;

  const statuses = order.vendorOrders.map((v) => v.status);
  const allCancelled = statuses.every((s) => s === "CANCELLED");
  const allReturnedOrCancelled = statuses.every(
    (s) => s === "CANCELLED" || s === "RETURNED"
  );
  const allTerminal = statuses.every(
    (s) => s === "DELIVERED" || s === "CANCELLED" || s === "RETURNED"
  );
  const anyDelivered = statuses.some((s) => s === "DELIVERED");
  const anyConfirmedOrBeyond = statuses.some(
    (s) => s !== "PENDING_CONFIRMATION" && s !== "CANCELLED"
  );

  let nextStatus = order.status;
  if (allCancelled) {
    nextStatus = "CANCELLED";
  } else if (allTerminal && anyDelivered) {
    nextStatus = "COMPLETED";
  } else if (allReturnedOrCancelled) {
    nextStatus = "CANCELLED";
  } else if (anyConfirmedOrBeyond && order.status === "PENDING_CONFIRMATION") {
    nextStatus = "CONFIRMED";
  }

  await tx.order.update({
    where: { id: orderId },
    data: {
      status: nextStatus,
      ...(nextStatus === "COMPLETED" && anyDelivered
        ? { paymentStatus: "PAID" }
        : {}),
    },
  });
}
