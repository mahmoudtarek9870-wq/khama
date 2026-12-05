import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email("البريد الإلكتروني غير صحيح"),
  password: z.string().min(4, "كلمة المرور مطلوبة"),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, "الاسم يجب أن يكون حرفين على الأقل"),
  email: z.string().trim().email("البريد الإلكتروني غير صحيح"),
  phone: z.string().trim().min(8, "رقم الهاتف غير صحيح"),
  password: z.string().min(6, "كلمة المرور يجب أن تكون 6 أحرف على الأقل"),
});

export const demoSwitchSchema = z.object({
  role: z.enum(["CUSTOMER", "VENDOR", "ADMIN"]),
  vendorSlug: z.string().trim().optional(),
});

export const cartQuoteSchema = z.object({
  items: z
    .array(
      z.object({
        variantId: z.string().min(1),
        quantity: z.number().int().min(1).max(50),
      })
    )
    .default([]),
  governorate: z
    .enum(["Cairo", "Giza", "Alexandria", "Delta", "UpperEgypt"])
    .default("Cairo"),
  promoCode: z.string().trim().optional(),
  locale: z.enum(["ar", "en"]).optional(),
});

export const checkoutSchema = z.object({
  items: z
    .array(
      z.object({
        variantId: z.string().min(1, "معرف المقاس مطلوب"),
        quantity: z
          .number()
          .int()
          .min(1, "الكمية يجب أن تكون 1 على الأقل")
          .max(50),
      })
    )
    .min(1, "السلة فارغة — أضف منتجاً واحداً على الأقل"),
  customerName: z.string().trim().min(2, "الاسم الكامل مطلوب"),
  customerPhone: z.string().trim().min(8, "رقم الهاتف المصري مطلوب"),
  shippingAddress: z.string().trim().min(5, "عنوان التوصيل التفصيلي مطلوب"),
  governorate: z.enum(["Cairo", "Giza", "Alexandria", "Delta", "UpperEgypt"]),
  paymentMethod: z.enum(["COD", "INSTAPAY", "VODAFONE_CASH", "ONLINE"]),
  paymentScope: z.enum(["NONE", "SHIPPING_DEPOSIT", "FULL"]).default("NONE"),
  paymentReceiptUrl: z.string().trim().optional().nullable(),
  senderReference: z.string().trim().max(120).optional().nullable(),
  promoCode: z.string().trim().optional(),
});

export const createReviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  fitFeedback: z.enum(["RUNS_SMALL", "TRUE_TO_SIZE", "RUNS_LARGE"]),
  comment: z.string().trim().min(3, "اكتب تعليقاً لا يقل عن 3 أحرف").max(600),
  imageUrl: z.string().trim().optional().nullable(),
});

export const createReturnSchema = z.object({
  vendorOrderId: z.string().min(1),
  orderItemId: z.string().min(1),
  type: z.enum(["EXCHANGE", "REFUND"]),
  requestedSize: z
    .enum(["XS", "S", "M", "L", "XL", "XXL"])
    .optional()
    .nullable(),
  reason: z
    .string()
    .trim()
    .min(5, "يرجى توضيح سبب الطلب (5 أحرف على الأقل)")
    .max(500),
});

export const updateReturnStatusSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED", "COMPLETED"]),
});

export const vendorApplySchema = z.object({
  storeName: z.string().trim().min(2, "اسم البراند مطلوب"),
  bio: z.string().trim().min(10, "نبذة البراند يجب أن تكون 10 أحرف على الأقل"),
  socialHandle: z.string().trim().min(2, "حساب إنستجرام أو تيك توك مطلوب"),
  phone: z.string().trim().min(8, "رقم التواصل مطلوب"),
  returnPolicy: z.string().trim().min(8, "سياسة الاستبدال والاسترجاع مطلوبة"),
  email: z.string().trim().email("البريد الإلكتروني غير صحيح").optional(),
  ownerName: z.string().trim().min(2).optional(),
});

export const vendorOrderUpdateSchema = z.object({
  status: z.enum(["READY_FOR_PICKUP"]),
});

export const adminVerifyPaymentSchema = z.object({
  decision: z.enum(["APPROVE", "REJECT"]),
  rejectionReason: z.string().trim().max(300).optional(),
});

export const adminSubOrderUpdateSchema = z.object({
  status: z.enum([
    "CONFIRMED",
    "READY_FOR_PICKUP",
    "SHIPPED",
    "DELIVERED",
    "CANCELLED",
    "RETURNED",
  ]),
  courierName: z
    .enum(["BOSTA", "TURBO", "MYLERZ", "SIDEUP", "OTHER"])
    .optional()
    .nullable(),
  trackingNumber: z.string().trim().max(100).optional().nullable(),
  actualShippingCost: z.number().min(0).max(10000).optional().nullable(),
  codCollectedAmount: z.number().min(0).max(500000).optional().nullable(),
});

export const adminVendorSettlementSchema = z.object({
  vendorId: z.string().min(1),
  entryIds: z.array(z.string().min(1)).optional(),
  payoutMethod: z.enum(["INSTAPAY", "BANK_TRANSFER", "VODAFONE_CASH", "CASH"]),
  referenceNumber: z.string().trim().max(120).optional(),
  receiptUrl: z.string().trim().max(500).optional().nullable(),
  notes: z.string().trim().max(400).optional(),
});

const optionalEnText = (maxLen = 2000) =>
  z
    .string()
    .max(maxLen, "النص الإنجليزي أطول من الحد المسموح")
    .optional()
    .nullable()
    .transform((v) => {
      const trimmed = v?.trim();
      return trimmed && trimmed.length > 0 ? trimmed : null;
    });

export const vendorProductCreateSchema = z.object({
  title: z.string().trim().min(3, "اسم المنتج مطلوب"),
  titleEn: optionalEnText(160),
  categoryId: z.string().min(1, "القسم مطلوب"),
  description: z.string().trim().min(10, "وصف المنتج مطلوب"),
  descriptionEn: optionalEnText(2000),
  basePrice: z.number().positive("السعر يجب أن يكون أكبر من صفر"),
  cutType: z.enum(["SLIM", "REGULAR", "OVERSIZED"]).optional(),
  sizeChartJson: z.string().min(2).optional(),
  imageUrls: z.array(z.string().trim().min(1)).optional(),
  variants: z
    .array(
      z.object({
        size: z.enum(["XS", "S", "M", "L", "XL", "XXL"]),
        colorName: z.string().trim().min(1, "اسم اللون مطلوب"),
        colorHex: z
          .string()
          .regex(/^#[0-9a-fA-F]{6}$/, "كود اللون غير صحيح"),
        sku: z.string().trim().min(2, "كود SKU مطلوب"),
        stockQuantity: z.number().int().min(0),
        priceOverride: z.number().positive().optional().nullable(),
        imageUrl: z.string().trim().optional().nullable(),
      })
    )
    .min(1, "يجب إضافة مقاس/لون واحد على الأقل"),
});

export const vendorVariantUpdateSchema = z.object({
  stockQuantity: z.number().int().min(0, "المخزون لا يمكن أن يكون سالباً"),
  priceOverride: z.number().positive().optional().nullable(),
});

export const vendorSettingsSchema = z.object({
  bio: z.string().trim().min(10),
  bioEn: optionalEnText(1500),
  returnPolicy: z.string().trim().min(5),
  returnPolicyEn: optionalEnText(1000),
  storeNameEn: optionalEnText(120),
  freeShippingThreshold: z.number().min(0).optional().nullable(),
  telegramChatId: z.string().trim().max(64).optional().nullable(),
  telegramNotificationsEnabled: z.boolean().optional(),
});

export const createPromoSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3, "الكود يجب أن يكون 3 أحرف على الأقل")
    .max(24)
    .transform((v) => v.toUpperCase().replace(/\s+/g, "")),
  discountType: z.enum(["PERCENT", "FIXED"]),
  discountValue: z.number().positive("قيمة الخصم يجب أن تكون موجبة"),
  minOrderValue: z.number().min(0).default(0),
  vendorId: z.string().optional().nullable(),
});

export const adminVendorUpdateSchema = z.object({
  status: z.enum(["PENDING", "APPROVED", "SUSPENDED"]).optional(),
  commissionRate: z.number().min(0).max(50).optional(),
  isVerified: z.boolean().optional(),
  telegramChatId: z.string().trim().max(64).optional().nullable(),
  telegramNotificationsEnabled: z.boolean().optional(),
});

export const adminCategoryCreateSchema = z.object({
  name: z.string().trim().min(2, "اسم القسم مطلوب"),
  slug: z
    .string()
    .trim()
    .min(2)
    .transform((s) => s.toLowerCase().replace(/\s+/g, "-")),
  parentId: z.string().optional().nullable(),
});
