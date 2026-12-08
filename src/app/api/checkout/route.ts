import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getCurrentUser,
  isPhoneVerificationRequiredForCod,
} from "@/lib/auth";
import {
  CheckoutBusinessError,
  computeCartQuote,
} from "@/lib/checkout-engine";
import { isOnlineGatewaysEnabled, roundMoney } from "@/lib/constants";
import { assertSameOrigin } from "@/lib/http";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { revalidateStorefrontPaths } from "@/lib/revalidate-storefront";
import { readPrivateObjectMetadata } from "@/lib/storage-provider";
import {
  checkoutSchema,
  PRIVATE_RECEIPT_KEY_REGEX,
} from "@/lib/validations";

function normalizePhoneDigits(phone: string): string {
  return phone.replace(/\D/g, "");
}

function getMaxOpenCodOrders(): number {
  const parsed = Number(process.env.MAX_OPEN_COD_ORDERS);
  return Number.isFinite(parsed) && parsed >= 1 ? Math.floor(parsed) : 3;
}

function isTransientDbWriteConflict(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = (err as { code?: unknown }).code;
  if (
    code === "P2034" ||
    code === "P2028" ||
    code === "P1008" ||
    code === "40001" ||
    code === "40P01"
  ) {
    return true;
  }
  const metaCode = (err as { meta?: { code?: unknown } }).meta?.code;
  if (metaCode === "40001" || metaCode === "40P01") {
    return true;
  }
  const msg = err instanceof Error ? err.message : "";
  return /database is locked|SQLITE_BUSY|write conflict|deadlock|could not serialize access|40001|40P01|unable to start a transaction|transaction already closed|timed out/i.test(
    msg
  );
}

export async function POST(request: NextRequest) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "يرجى تسجيل الدخول أو اختيار دور المشتري لإتمام الطلب" },
        { status: 401 }
      );
    }

    const ip = getClientIp(request);
    const userLimit = checkRateLimit({
      key: `checkout-user:${user.id}`,
      limit: 20,
      windowMs: 15 * 60 * 1000,
      message: "تم إرسال طلبات متكررة بسرعة كبيرة. يرجى الانتظار قليلاً قبل المحاولة مجدداً",
    });
    if (userLimit.response) return userLimit.response;

    const ipLimit = checkRateLimit({
      key: `checkout-ip:${ip}`,
      limit: 40,
      windowMs: 15 * 60 * 1000,
    });
    if (ipLimit.response) return ipLimit.response;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "صيغة بيانات الطلب غير صالحة" },
        { status: 400 }
      );
    }

    const parsed = checkoutSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات الطلب غير مكتملة" },
        { status: 400 }
      );
    }

    const input = parsed.data;

    if (input.paymentMethod === "COD" && isPhoneVerificationRequiredForCod()) {
      if (!user.phoneVerifiedAt) {
        return NextResponse.json(
          {
            error:
              "يرجى تأكيد رقم الموبايل المصري بكود التحقق (OTP) لإتمام الدفع عند الاستلام.",
            code: "PHONE_VERIFICATION_REQUIRED",
          },
          { status: 403 }
        );
      }
    }

    // Prevent attaching another user's private receipt key during checkout (IDOR defense)
    const rawReceipt = input.paymentReceiptUrl?.trim() || "";
    if (rawReceipt.startsWith("/api/receipts/file/")) {
      const receiptKey = rawReceipt.slice("/api/receipts/file/".length);
      if (!PRIVATE_RECEIPT_KEY_REGEX.test(receiptKey)) {
        return NextResponse.json(
          { error: "مفتاح إيصال التحويل غير صالح" },
          { status: 400 }
        );
      }
      if (user.role !== "ADMIN") {
        const meta = await readPrivateObjectMetadata<{
          uploadedByUserId?: unknown;
        }>({
          namespace: "receipts",
          key: receiptKey,
        });
        if (!meta || meta.uploadedByUserId !== user.id) {
          return NextResponse.json(
            { error: "إيصال التحويل المرفق لا يخص حسابك الحالي" },
            { status: 403 }
          );
        }
      }
    }

    const executeCheckout = async () =>
      prisma.$transaction(
        async (tx) => {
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

        // Anti-COD inventory-drain guard across account & normalized phone number
        if (input.paymentMethod === "COD") {
          const maxOpenCod = getMaxOpenCodOrders();
          const digits = normalizePhoneDigits(input.customerPhone);
          const phoneTail = digits.length >= 10 ? digits.slice(-10) : digits;
          const recentOpenCod = await tx.order.findMany({
            where: {
              paymentMethod: "COD",
              status: { in: ["PENDING_CONFIRMATION", "CONFIRMED"] },
            },
            select: { id: true, customerId: true, customerPhone: true },
            orderBy: { createdAt: "desc" },
            take: 500,
          });
          const matchingCount = recentOpenCod.filter((ord) => {
            if (ord.customerId === user.id) return true;
            if (phoneTail.length < 8) return false;
            return normalizePhoneDigits(ord.customerPhone).endsWith(phoneTail);
          }).length;

          if (matchingCount >= maxOpenCod) {
            throw new CheckoutBusinessError(
              `لديك ${matchingCount} طلبات دفع عند الاستلام قيد المراجعة أو التنفيذ بالفعل. يرجى إتمامها أولاً أو اختيار التحويل.`,
              429
            );
          }
        }

      // 7a. Consolidate cumulative requested quantity per variantId across all groups
      // and execute atomic conditional decrements in sorted ID order inside transaction.
      const totalDecrementByVariant = new Map<
        string,
        { qty: number; label: string }
      >();
      for (const group of quote.vendorGroups) {
        for (const item of group.items) {
          const existing = totalDecrementByVariant.get(item.variantId);
          totalDecrementByVariant.set(item.variantId, {
            qty: (existing?.qty ?? 0) + item.quantity,
            label:
              existing?.label ??
              `"${item.productTitle}" (${item.colorName} - ${item.size})`,
          });
        }
      }

      const sortedDecrements = Array.from(
        totalDecrementByVariant.entries()
      ).sort((a, b) => a[0].localeCompare(b[0]));

      for (const [variantId, { qty, label }] of sortedDecrements) {
        const updated = await tx.productVariant.updateMany({
          where: {
            id: variantId,
            stockQuantity: { gte: qty },
          },
          data: {
            stockQuantity: { decrement: qty },
          },
        });

        if (updated.count !== 1) {
          throw new CheckoutBusinessError(
            `الكمية المطلوبة من ${label} غير متوفرة حالياً`,
            409
          );
        }
      }

      if (quote.appliedPromoMeta) {
        const { id: promoId, maxUses } = quote.appliedPromoMeta;
        const promoUpdated = await tx.promoCode.updateMany({
          where: {
            id: promoId,
            isActive: true,
            ...(maxUses !== null ? { usedCount: { lt: maxUses } } : {}),
          },
          data: { usedCount: { increment: 1 } },
        });
        if (promoUpdated.count !== 1) {
          throw new CheckoutBusinessError(
            "كود الخصم المستخدم نفد حد استخدامه الأقصى للتو",
            409
          );
        }
      }

      const orderNumber = `KHM-${Date.now().toString().slice(-6)}-${crypto
        .randomBytes(2)
        .toString("hex")
        .toUpperCase()}`;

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
                  outfitId: item.outfitId ?? null,
                  outfitGroupKey: item.bundleGroupKey ?? null,
                  originalUnitPrice: item.originalUnitPrice ?? item.unitPrice,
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
        },
        { maxWait: 10000, timeout: 15000 }
      );

    let order;
    const maxAttempts = 15;
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      try {
        order = await executeCheckout();
        break;
      } catch (err) {
        if (
          !(err instanceof CheckoutBusinessError) &&
          isTransientDbWriteConflict(err) &&
          attempt < maxAttempts - 1
        ) {
          const jitterMax = Math.min(240, 45 * (attempt + 1));
          await new Promise((r) =>
            setTimeout(r, 25 + Math.floor(Math.random() * jitterMax))
          );
          continue;
        }
        throw err;
      }
    }

    if (order) {
      const productSlugs: string[] = [];
      const vendorSlugs: string[] = [];
      for (const vo of order.vendorOrders) {
        if (vo.vendor?.slug) vendorSlugs.push(vo.vendor.slug);
        for (const item of vo.items) {
          if (item.variant?.product?.slug) {
            productSlugs.push(item.variant.product.slug);
          }
        }
      }
      revalidateStorefrontPaths({ productSlugs, vendorSlugs });
    }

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
