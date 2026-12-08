import { NextRequest, NextResponse } from "next/server";
import type { VendorOrderStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAuthenticatedUser } from "@/lib/auth";
import { assertSameOrigin, SafeDomainError } from "@/lib/http";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { customerCancelOrderSchema } from "@/lib/validations";
import { restoreSubOrderStock, syncParentOrderStatus } from "@/lib/ledger";
import { recordAuditLog } from "@/lib/audit";
import { revalidateStorefrontPaths } from "@/lib/revalidate-storefront";

const CANCELLABLE_SUBORDER_STATUSES: ReadonlyArray<VendorOrderStatus> = [
  "PENDING_CONFIRMATION",
  "CONFIRMED",
  "READY_FOR_PICKUP",
];

const BLOCKED_AFTER_SHIPPED_STATUSES: ReadonlySet<VendorOrderStatus> = new Set([
  "SHIPPED",
  "DELIVERED",
  "RETURNED",
]);

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const auth = await requireAuthenticatedUser("يرجى تسجيل الدخول لإلغاء الطلب");
    if (!auth.user) return auth.errorResponse;
    const user = auth.user;

    const ip = getClientIp(request);
    const rate = checkRateLimit({
      key: `order-cancel:${user.id}:${ip}`,
      limit: 20,
      windowMs: 15 * 60 * 1000,
      message: "تم تجاوز عدد محاولات إلغاء الطلبات مؤقتاً. يرجى المحاولة بعد قليل",
    });
    if (rate.response) return rate.response;

    let rawBody: unknown = {};
    const rawText = await request.text();
    if (rawText.trim().length > 0) {
      try {
        rawBody = JSON.parse(rawText);
      } catch {
        return NextResponse.json(
          { error: "صيغة البيانات المرسلة (JSON) غير صالحة" },
          { status: 400 }
        );
      }
    }

    const parsed = customerCancelOrderSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات الإلغاء غير صالحة" },
        { status: 400 }
      );
    }

    const { id: orderId } = await context.params;
    const { vendorOrderId, reason } = parsed.data;
    const cancelReason = reason ?? "إلغاء الطلب بواسطة العميل قبل الشحن";

    const result = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: {
          vendorOrders: {
            select: {
              id: true,
              vendorId: true,
              status: true,
              vendor: { select: { slug: true } },
              items: {
                select: {
                  variant: {
                    select: {
                      product: { select: { slug: true } },
                    },
                  },
                },
              },
            },
          },
        },
      });

      if (!order) {
        throw new SafeDomainError("الطلب غير موجود", 404);
      }

      if (order.customerId !== user.id) {
        throw new SafeDomainError("غير مصرح لك بإلغاء هذا الطلب", 403);
      }

      if (order.vendorOrders.length === 0) {
        throw new SafeDomainError("لا توجد شحنات مرتبطة بهذا الطلب", 400);
      }

      const targetSubOrders = vendorOrderId
        ? order.vendorOrders.filter((vo) => vo.id === vendorOrderId)
        : order.vendorOrders;

      if (vendorOrderId && targetSubOrders.length === 0) {
        throw new SafeDomainError("الشحنة المطلوبة لا تتبع هذا الطلب", 404);
      }

      if (vendorOrderId) {
        const target = targetSubOrders[0]!;
        if (BLOCKED_AFTER_SHIPPED_STATUSES.has(target.status)) {
          throw new SafeDomainError(
            "لا يمكن إلغاء الشحنة بعد وصولها لمرحلة تم الشحن",
            400
          );
        }
        if (target.status === "CANCELLED") {
          throw new SafeDomainError("تم إلغاء هذه الشحنة بالفعل", 400);
        }
      } else {
        if (
          order.vendorOrders.some((vo) =>
            BLOCKED_AFTER_SHIPPED_STATUSES.has(vo.status)
          )
        ) {
          throw new SafeDomainError(
            "لا يمكن إلغاء الطلب بعد وصوله لمرحلة تم الشحن",
            400
          );
        }
        if (
          order.status === "CANCELLED" ||
          order.vendorOrders.every((vo) => vo.status === "CANCELLED")
        ) {
          throw new SafeDomainError("تم إلغاء هذا الطلب بالفعل", 400);
        }
      }

      const cancellableTargets = targetSubOrders.filter((vo) =>
        CANCELLABLE_SUBORDER_STATUSES.includes(vo.status)
      );

      if (cancellableTargets.length === 0) {
        throw new SafeDomainError(
          "لا يمكن إلغاء الطلب في حالته الحالية",
          400
        );
      }

      const cancelledIds: string[] = [];
      for (const vo of cancellableTargets) {
        const updated = await tx.vendorOrder.updateMany({
          where: {
            id: vo.id,
            status: { in: [...CANCELLABLE_SUBORDER_STATUSES] },
          },
          data: {
            status: "CANCELLED",
            cancelReason,
            cancelledByUserRole: "CUSTOMER",
            cancelledAfterConfirm: vo.status !== "PENDING_CONFIRMATION",
          },
        });

        if (updated.count !== 1) {
          throw new SafeDomainError(
            "تعذر إلغاء الطلب — تغيرت حالة الشحنة للتو إلى تم الشحن أو ملغي",
            409
          );
        }

        await restoreSubOrderStock(tx, vo.id);
        cancelledIds.push(vo.id);
      }

      await syncParentOrderStatus(tx, order.id);

      const refreshedOrder = await tx.order.findUniqueOrThrow({
        where: { id: order.id },
        select: {
          id: true,
          orderNumber: true,
          status: true,
        },
      });

      const productSlugs: string[] = [];
      const vendorSlugs: string[] = [];
      for (const vo of cancellableTargets) {
        if (vo.vendor?.slug) vendorSlugs.push(vo.vendor.slug);
        for (const item of vo.items) {
          if (item.variant?.product?.slug) {
            productSlugs.push(item.variant.product.slug);
          }
        }
      }

      return {
        order: refreshedOrder,
        cancelledVendorOrderIds: cancelledIds,
        productSlugs,
        vendorSlugs,
      };
    });

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: "CUSTOMER_ORDER_CANCEL",
      targetType: "Order",
      targetId: result.order.id,
      request,
      metadata: {
        orderNumber: result.order.orderNumber,
        cancelledVendorOrderIds: result.cancelledVendorOrderIds,
        reason: cancelReason,
      },
    });

    revalidateStorefrontPaths({
      productSlugs: result.productSlugs,
      vendorSlugs: result.vendorSlugs,
    });

    return NextResponse.json({
      ok: true,
      order: result.order,
      cancelledVendorOrderIds: result.cancelledVendorOrderIds,
    });
  } catch (err) {
    if (err instanceof SafeDomainError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "تعذر إلغاء الطلب حالياً" },
      { status: 500 }
    );
  }
}
