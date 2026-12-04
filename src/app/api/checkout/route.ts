import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  CheckoutBusinessError,
  computeCartQuote,
} from "@/lib/checkout-engine";
import { isOnlineGatewaysEnabled, roundMoney } from "@/lib/constants";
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
      const isTransfer =
        input.paymentMethod === "INSTAPAY" ||
        input.paymentMethod === "VODAFONE_CASH";

      if (input.paymentMethod === "ONLINE" && !isOnlineGatewaysEnabled()) {
        throw new CheckoutBusinessError(
          "بوابة الدفع الإلكتروني معطلة حالياً. يرجى اختيار الدفع عند الاستلام أو التحويل.",
          400
        );
      }

      let resolvedScope: "NONE" | "SHIPPING_DEPOSIT" | "FULL" = "NONE";
      let paidAmount = 0;
      let remainingCodAmount = quote.totalAmount;
      let paymentVerificationStatus:
        | "NOT_REQUIRED"
        | "PENDING_REVIEW" = "NOT_REQUIRED";
      let paymentReceiptUrl: string | null = null;
      let senderReference: string | null = null;

      if (isTransfer) {
        if (
          input.paymentScope !== "FULL" &&
          input.paymentScope !== "SHIPPING_DEPOSIT"
        ) {
          throw new CheckoutBusinessError(
            "يرجى اختيار نطاق الدفع: كامل قيمة الطلب أو عربون الشحن فقط",
            400
          );
        }
        const receipt = input.paymentReceiptUrl?.trim() || "";
        if (!receipt) {
          throw new CheckoutBusinessError(
            "يرجى رفع صورة إيصال التحويل لإتمام الطلب",
            400
          );
        }
        if (
          input.paymentScope === "SHIPPING_DEPOSIT" &&
          quote.shippingTotal <= 0
        ) {
          throw new CheckoutBusinessError(
            "الشحن مجاني لهذا الطلب بالفعل — اختر دفع كامل الطلب أو الدفع عند الاستلام",
            400
          );
        }

        resolvedScope = input.paymentScope;
        paidAmount =
          resolvedScope === "FULL"
            ? roundMoney(quote.totalAmount)
            : roundMoney(quote.shippingTotal);
        remainingCodAmount = roundMoney(
          Math.max(0, quote.totalAmount - paidAmount)
        );
        paymentVerificationStatus = "PENDING_REVIEW";
        paymentReceiptUrl = receipt;
        senderReference = input.senderReference?.trim() || null;
      }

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
          status: "PENDING_CONFIRMATION",
          paymentMethod: input.paymentMethod,
          paymentScope: resolvedScope,
          paidAmount,
          remainingCodAmount,
          paymentReceiptUrl,
          senderReference,
          paymentVerificationStatus,
          paymentStatus: "PENDING",
          vendorOrders: {
            create: quote.vendorGroups.map((group) => ({
              vendorId: group.vendor.id,
              subtotal: group.subtotal,
              shippingFee: group.shippingFee,
              discountAllocated: group.discountAllocated,
              commissionAmount: group.commissionAmount,
              netPayout: group.netPayout,
              status: "PENDING_CONFIRMATION",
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
