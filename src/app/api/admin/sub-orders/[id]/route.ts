import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/auth";
import { assertSameOrigin, parseJsonBody, SafeDomainError } from "@/lib/http";
import { adminSubOrderUpdateSchema } from "@/lib/validations";
import { recordAuditLog } from "@/lib/audit";
import {
  postDeliveryLedgerEntry,
  restoreSubOrderStock,
  syncParentOrderStatus,
} from "@/lib/ledger";
import { roundMoney } from "@/lib/constants";
import { revalidateStorefrontPaths } from "@/lib/revalidate-storefront";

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
    const parsed = adminSubOrderUpdateSchema.safeParse(json.body);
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
        include: {
          order: true,
          vendor: true,
          items: {
            include: {
              variant: {
                include: {
                  product: { select: { slug: true } },
                },
              },
            },
          },
        },
      });
      if (!existing) {
        throw new SafeDomainError("الشحنة غير موجودة", 404);
      }

      if (
        existing.status === "PENDING_CONFIRMATION" &&
        input.status !== "CANCELLED"
      ) {
        throw new SafeDomainError(
          "لا يمكن شحن أو معالجة طلب بانتظار التأكيد — قم بتأكيد الطلب الأم أولاً",
          400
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
          throw new SafeDomainError(
            "يرجى تحديد شركة الشحن قبل تحويل الحالة إلى تم الشحن",
            400
          );
        }
        if (!nextTracking) {
          throw new SafeDomainError("يرجى إدخال رقم بوليصة الشحن (AWB)", 400);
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
      let restoredStock = false;
      if (input.status === "DELIVERED") {
        ledgerEntry = await postDeliveryLedgerEntry(tx, existing.id);
      } else if (input.status === "CANCELLED" || input.status === "RETURNED") {
        restoredStock = await restoreSubOrderStock(tx, existing.id);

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

      return {
        vendorOrder: updated,
        ledgerEntry,
        restoredStock,
        vendorSlug: existing.vendor.slug,
        productSlugs: existing.items.map((item) => item.variant.product.slug),
      };
    });

    await recordAuditLog({
      actorId: auth.user.id,
      actorRole: auth.user.role,
      action: "ADMIN_SUBORDER_UPDATE",
      targetType: "VendorOrder",
      targetId: result.vendorOrder.id,
      request,
      metadata: {
        status: result.vendorOrder.status,
        trackingNumber: result.vendorOrder.trackingNumber,
      },
    });

    if (result.restoredStock) {
      revalidateStorefrontPaths({
        productSlugs: result.productSlugs,
        vendorSlugs: [result.vendorSlug],
      });
    }

    return NextResponse.json({
      vendorOrder: result.vendorOrder,
      ledgerEntry: result.ledgerEntry,
    });
  } catch (err) {
    if (err instanceof SafeDomainError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "تعذر تحديث حالة الشحنة" },
      { status: 500 }
    );
  }
}
