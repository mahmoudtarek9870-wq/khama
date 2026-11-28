import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  CheckoutBusinessError,
  computeCartQuote,
} from "@/lib/checkout-engine";
import { checkoutSchema } from "@/lib/validations";

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "يرجى تسجيل الدخول أو اختيار دور المشتري لإتمام الطلب" },
        { status: 401 }
      );
    }

    const body = await request.json();
    const parsed = checkoutSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات الطلب غير مكتملة" },
        { status: 400 }
      );
    }

    const input = parsed.data;

    const order = await prisma.$transaction(async (tx) => {
      // 1-6. Compute fresh prices, stock checks, per-vendor shipping, promo allocation, commission & payout
      const quote = await computeCartQuote(tx, {
        items: input.items,
        governorate: input.governorate,
        promoCode: input.promoCode,
        strict: true,
      });

      if (quote.vendorGroups.length === 0) {
        throw new CheckoutBusinessError("السلة فارغة — أضف منتجات أولاً", 400);
      }

      // 7a. Atomically decrement stock per variant inside the transaction
      for (const group of quote.vendorGroups) {
        for (const item of group.items) {
          const updated = await tx.productVariant.updateMany({
            where: {
              id: item.variantId,
              stockQuantity: { gte: item.quantity },
            },
            data: {
              stockQuantity: { decrement: item.quantity },
            },
          });

          if (updated.count !== 1) {
            throw new CheckoutBusinessError(
              `الكمية المطلوبة من "${item.productTitle}" (${item.colorName} - ${item.size}) غير متوفرة حالياً`,
              409
            );
          }
        }
      }

      const orderNumber = `KHM-${Date.now().toString().slice(-6)}${crypto.randomInt(
        10,
        99
      )}`;

      // 7b. Create 1 Master Order + N VendorOrders + OrderItems
      return tx.order.create({
        data: {
          orderNumber,
          customerId: user.id,
          customerName: input.customerName,
          customerPhone: input.customerPhone,
          shippingAddress: input.shippingAddress,
          governorate: input.governorate,
          subtotalAmount: quote.subtotalAmount,
          shippingTotal: quote.shippingTotal,
          discountAmount: quote.discountAmount,
          totalAmount: quote.totalAmount,
          promoCodeUsed: quote.promoApplied?.code ?? null,
          paymentMethod: input.paymentMethod,
          paymentStatus: input.paymentMethod === "ONLINE" ? "PAID" : "PENDING",
          vendorOrders: {
            create: quote.vendorGroups.map((group) => ({
              vendorId: group.vendor.id,
              subtotal: group.subtotal,
              shippingFee: group.shippingFee,
              discountAllocated: group.discountAllocated,
              commissionAmount: group.commissionAmount,
              netPayout: group.netPayout,
              status: "PENDING",
              items: {
                create: group.items.map((item) => ({
                  variantId: item.variantId,
                  quantity: item.quantity,
                  unitPrice: item.unitPrice,
                })),
              },
            })),
          },
        },
        include: {
          vendorOrders: {
            include: {
              vendor: {
                select: { id: true, storeName: true, slug: true, logoUrl: true },
              },
              items: {
                include: {
                  variant: {
                    include: {
                      product: { select: { id: true, title: true, slug: true } },
                    },
                  },
                },
              },
            },
          },
        },
      });
    });

    return NextResponse.json({ order }, { status: 201 });
  } catch (err) {
    if (err instanceof CheckoutBusinessError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "تعذر إتمام الطلب، يرجى المحاولة مرة أخرى" },
      { status: 500 }
    );
  }
}
