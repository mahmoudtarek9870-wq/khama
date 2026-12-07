import { z } from "zod";
import { normalizeEgyptPhone } from "./phone";
import { normalizeSocialHandleForSave } from "./social";

export function isSafeAssetUrl(raw: string): boolean {
  const val = raw.trim();
  if (!val || val.length > 500) return false;
  if (/[\u0000-\u001F\u007F]/.test(val)) return false;

  if (val.startsWith("/")) {
    return (
      !val.startsWith("//") &&
      !val.includes("..") &&
      !val.includes("\\")
    );
  }

  try {
    const parsed = new URL(val);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

const safeAssetUrl = z
  .string()
  .trim()
  .min(1)
  .max(500)
  .refine(isSafeAssetUrl, "رابط الصورة أو الإيصال غير صالح");

const optionalSafeAssetUrl = z
  .string()
  .trim()
  .max(500)
  .optional()
  .nullable()
  .refine(
    (v) => !v || v.length === 0 || isSafeAssetUrl(v),
    "رابط الصورة أو الإيصال غير صالح"
  );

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

export const strongPasswordSchema = z
  .string()
  .min(8, "كلمة المرور يجب أن تكون 8 أحرف على الأقل")
  .max(128, "كلمة المرور طويلة جداً")
  .refine(
    (v) => /[a-zA-Z]/.test(v) && /\d/.test(v),
    "كلمة المرور يجب أن تحتوي على حرف إنجليزي واحد ورقم واحد على الأقل"
  );

export const productGenderSchema = z.enum(["MEN", "WOMEN", "UNISEX"]);
export const genderPreferenceSchema = z.enum(["ALL", "MEN", "WOMEN"]);

export function parseGenderPreferenceQuery(raw: string | null | undefined):
  | { ok: true; gender?: "ALL" | "MEN" | "WOMEN" }
  | { ok: false; error: string } {
  const trimmed = raw?.trim();
  if (!trimmed) return { ok: true };
  const parsed = genderPreferenceSchema.safeParse(trimmed.toUpperCase());
  if (!parsed.success) {
    return { ok: false, error: "قيمة تصنيف الفئة غير صالحة" };
  }
  return { ok: true, gender: parsed.data };
}

export function parseLoginIdentifier(raw: string):
  | { kind: "email"; value: string }
  | { kind: "phone"; value: string }
  | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 254) return null;
  if (trimmed.includes("@")) {
    const emailCheck = z.string().email().safeParse(trimmed);
    if (!emailCheck.success) return null;
    return { kind: "email", value: trimmed.toLowerCase() };
  }
  const normalizedPhone = normalizeEgyptPhone(trimmed);
  if (!normalizedPhone) return null;
  return { kind: "phone", value: normalizedPhone };
}

export const loginSchema = z
  .object({
    identifier: z.string().trim().optional(),
    email: z.string().trim().optional(),
    password: z.string().min(4, "كلمة المرور مطلوبة"),
  })
  .superRefine((val, ctx) => {
    const raw = (val.identifier ?? val.email ?? "").trim();
    if (!raw) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "يرجى إدخال البريد الإلكتروني أو رقم الموبايل",
        path: ["identifier"],
      });
      return;
    }
    if (!parseLoginIdentifier(raw)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "البريد الإلكتروني أو رقم الموبايل غير صحيح",
        path: ["identifier"],
      });
    }
  })
  .transform((val) => {
    const resolved = parseLoginIdentifier(
      (val.identifier ?? val.email ?? "").trim()
    )!;
    return {
      identifierType: resolved.kind,
      identifierValue: resolved.value,
      password: val.password,
    };
  });

export const registerSchema = z.object({
  name: z.string().trim().min(2, "الاسم يجب أن يكون حرفين على الأقل"),
  email: z.string().trim().email("البريد الإلكتروني غير صحيح"),
  phone: z.string().trim().min(8, "رقم الهاتف غير صحيح"),
  password: strongPasswordSchema,
  shoppingPreference: genderPreferenceSchema.optional().default("ALL"),
  locale: z.enum(["ar", "en"]).optional(),
  acceptedTerms: z.literal(true, {
    message: "يجب الموافقة على الشروط والأحكام وسياسة الخصوصية",
  }),
});

export const deleteAccountSchema = z.object({
  currentPassword: z.string().min(1, "كلمة المرور الحالية مطلوبة لتأكيد حذف الحساب"),
});

export const emailOtpVerifySchema = z.object({
  email: z.string().trim().email("البريد الإلكتروني غير صحيح"),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "كود التحقق يجب أن يتكون من 6 أرقام"),
});

export const emailOtpResendSchema = z.object({
  email: z.string().trim().email("البريد الإلكتروني غير صحيح"),
  locale: z.enum(["ar", "en"]).optional(),
});

export const userPreferencesUpdateSchema = z.object({
  shoppingPreference: genderPreferenceSchema,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "كلمة المرور الحالية مطلوبة"),
  newPassword: strongPasswordSchema,
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email("البريد الإلكتروني غير صحيح"),
  locale: z.enum(["ar", "en"]).optional(),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(20, "رمز التفعيل غير صالح").max(200),
  newPassword: strongPasswordSchema,
});

export const twoFactorVerifySchema = z.object({
  code: z.string().trim().min(6, "كود التحقق غير صالح").max(32),
});

export const adminTwoFactorSetupSchema = z.object({
  currentPassword: z.string().min(1, "كلمة المرور الحالية مطلوبة"),
});

export const adminTwoFactorEnableSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "كود المصادقة يجب أن يتكون من 6 أرقام"),
});

export const adminTwoFactorDisableSchema = z.object({
  currentPassword: z.string().min(1, "كلمة المرور الحالية مطلوبة"),
  code: z.string().trim().min(6, "كود المصادقة غير صالح").max(32),
});

export const phoneOtpRequestSchema = z.object({
  phone: z.string().trim().min(8, "رقم الموبايل المصري غير صحيح").max(25),
  purpose: z.literal("VERIFY_PHONE", {
    message: "هذه الخدمة متاحة لتأكيد رقم الموبايل داخل الحساب فقط",
  }),
  locale: z.enum(["ar", "en"]).optional(),
});

export const phoneOtpVerifySchema = z.object({
  phone: z.string().trim().min(8, "رقم الموبايل المصري غير صحيح").max(25),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "كود التحقق يجب أن يتكون من 6 أرقام"),
  purpose: z.literal("VERIFY_PHONE", {
    message: "هذه الخدمة متاحة لتأكيد رقم الموبايل داخل الحساب فقط",
  }),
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
        outfitId: z.string().min(1).optional().nullable(),
        bundleGroupKey: z.string().trim().min(1).max(120).optional().nullable(),
      })
    )
    .max(50, "الحد الأقصى لعناصر السلة هو 50 صنفاً")
    .default([]),
  governorate: z
    .enum(["Cairo", "Giza", "Alexandria", "Delta", "UpperEgypt"])
    .default("Cairo"),
  promoCode: z.string().trim().max(32).optional(),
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
        outfitId: z.string().min(1).optional().nullable(),
        bundleGroupKey: z.string().trim().min(1).max(120).optional().nullable(),
      })
    )
    .min(1, "السلة فارغة — أضف منتجاً واحداً على الأقل")
    .max(50, "الحد الأقصى لعناصر الطلب هو 50 صنفاً"),
  customerName: z.string().trim().min(2, "الاسم الكامل مطلوب").max(120),
  customerPhone: z.string().trim().min(8, "رقم الهاتف المصري مطلوب").max(32),
  shippingAddress: z.string().trim().min(5, "عنوان التوصيل التفصيلي مطلوب").max(300),
  governorate: z.enum(["Cairo", "Giza", "Alexandria", "Delta", "UpperEgypt"]),
  paymentMethod: z.enum(["COD", "INSTAPAY", "VODAFONE_CASH", "ONLINE"]),
  paymentScope: z.enum(["NONE", "SHIPPING_DEPOSIT", "FULL"]).default("NONE"),
  paymentReceiptUrl: optionalSafeAssetUrl,
  senderReference: z.string().trim().max(120).optional().nullable(),
  promoCode: z.string().trim().max(32).optional(),
});

export const createReviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  fitFeedback: z.enum(["RUNS_SMALL", "TRUE_TO_SIZE", "RUNS_LARGE"]),
  comment: z.string().trim().min(3, "اكتب تعليقاً لا يقل عن 3 أحرف").max(600),
  imageUrl: optionalSafeAssetUrl,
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

export const customerCancelOrderSchema = z.object({
  vendorOrderId: z.string().trim().min(1).optional(),
  reason: z
    .string()
    .trim()
    .max(300, "سبب الإلغاء أطول من الحد المسموح")
    .optional()
    .nullable()
    .transform((v) => {
      const trimmed = v?.trim();
      return trimmed && trimmed.length > 0 ? trimmed : null;
    }),
});

export const PRIVATE_KYC_KEY_REGEX =
  /^kyc_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|pdf)$/i;

export const PRIVATE_RECEIPT_KEY_REGEX =
  /^rcpt_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/i;

export const governorateSchema = z.enum([
  "Cairo",
  "Giza",
  "Alexandria",
  "Delta",
  "UpperEgypt",
]);
export const vendorTargetAudienceSchema = z.enum(["MEN", "WOMEN", "UNISEX"]);
export const vendorPayoutMethodSchema = z.enum([
  "INSTAPAY",
  "MOBILE_WALLET",
  "BANK_TRANSFER",
]);

export function normalizePayoutDestination(
  method: "INSTAPAY" | "MOBILE_WALLET" | "BANK_TRANSFER",
  raw: string
): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (method === "MOBILE_WALLET") {
    return normalizeEgyptPhone(trimmed);
  }
  if (method === "BANK_TRANSFER") {
    const clean = trimmed.replace(/\s+/g, "").toUpperCase();
    return /^EG\d{27}$/.test(clean) ? clean : null;
  }
  // INSTAPAY: either Egyptian mobile number or InstaPay handle (user@instapay / user@bank)
  const phone = normalizeEgyptPhone(trimmed);
  if (phone) return phone;
  return /^[a-zA-Z0-9._-]{3,60}@[a-zA-Z0-9.-]{2,40}$/.test(trimmed)
    ? trimmed.toLowerCase()
    : null;
}

const optionalPrivateKycKey = z
  .string()
  .trim()
  .max(120)
  .optional()
  .nullable()
  .transform((v) => {
    if (v === undefined) return undefined;
    const trimmed = v?.trim();
    return trimmed && trimmed.length > 0 ? trimmed : null;
  })
  .refine(
    (v) => v === undefined || v === null || PRIVATE_KYC_KEY_REGEX.test(v),
    "مفتاح مستند التوثيق غير صالح"
  );

export const vendorApplySchema = z.object({
  storeName: z.string().trim().min(2, "اسم البراند مطلوب").max(120),
  storeNameEn: optionalEnText(120),
  ownerName: z
    .string()
    .trim()
    .min(3, "اسم المؤسس / المسؤول مطلوب (3 أحرف على الأقل)")
    .max(120),
  email: z
    .string()
    .trim()
    .email("البريد الإلكتروني الصحيح مطلوب")
    .transform((v) => v.toLowerCase()),
  phone: z
    .string()
    .trim()
    .min(8, "رقم التواصل مطلوب")
    .max(32)
    .refine(
      (v) => Boolean(normalizeEgyptPhone(v)),
      "يرجى إدخال رقم موبايل مصري صحيح (010 / 011 / 012 / 015)"
    )
    .transform((v) => normalizeEgyptPhone(v)!),
  pickupGovernorate: governorateSchema,
  targetAudience: vendorTargetAudienceSchema,
  socialHandle: z
    .string()
    .trim()
    .min(2, "حساب إنستجرام أو تيك توك مطلوب")
    .max(200)
    .refine(
      (v) => Boolean(normalizeSocialHandleForSave(v)),
      "رابط أو اسم حساب إنستجرام / تيك توك غير صالح"
    )
    .transform((v) => normalizeSocialHandleForSave(v) ?? v.trim()),
  bio: z.string().trim().min(10, "نبذة البراند يجب أن تكون 10 أحرف على الأقل").max(1500),
  returnPolicy: z.string().trim().min(8, "سياسة الاستبدال والاسترجاع مطلوبة").max(1000),
  kycNationalIdFrontUrl: optionalPrivateKycKey,
  kycNationalIdBackUrl: optionalPrivateKycKey,
  acceptedTerms: z.literal(true, {
    message: "يجب الموافقة على شروط تجار مرسال ونسبة العمولة (10%)",
  }),
});

export const vendorOnboardingSchema = z
  .object({
    logoUrl: safeAssetUrl,
    pickupGovernorate: governorateSchema,
    pickupAddress: z
      .string()
      .trim()
      .min(8, "عنوان الاستلام التفصيلي مطلوب (8 أحرف على الأقل)")
      .max(300),
    warehousePhone: z
      .string()
      .trim()
      .max(32)
      .optional()
      .nullable()
      .transform((v) => {
        const trimmed = v?.trim();
        return trimmed && trimmed.length > 0 ? trimmed : null;
      })
      .refine(
        (v) => v === null || Boolean(normalizeEgyptPhone(v)),
        "رقم هاتف المستودع غير صحيح"
      )
      .transform((v) => (v ? normalizeEgyptPhone(v) : null)),
    payoutMethod: vendorPayoutMethodSchema,
    payoutAccountName: z
      .string()
      .trim()
      .min(3, "اسم المستفيد من المستحقات مطلوب (3 أحرف على الأقل)")
      .max(120),
    payoutDestination: z
      .string()
      .trim()
      .min(4, "بيانات حساب التحصيل مطلوبة")
      .max(120),
    payoutBankName: optionalEnText(120),
    kycNationalIdFrontUrl: optionalPrivateKycKey,
    kycNationalIdBackUrl: optionalPrivateKycKey,
    kycCommercialRegUrl: optionalPrivateKycKey,
    kycTaxCardUrl: optionalPrivateKycKey,
    submitForReview: z.boolean().optional().default(true),
  })
  .superRefine((val, ctx) => {
    const normalized = normalizePayoutDestination(
      val.payoutMethod,
      val.payoutDestination
    );
    if (!normalized) {
      const msg =
        val.payoutMethod === "MOBILE_WALLET"
          ? "رقم المحفظة الإلكترونية غير صحيح (مثال: 010xxxxxxxx)"
          : val.payoutMethod === "BANK_TRANSFER"
          ? "رقم الـ IBAN المصري يجب أن يبدأ بـ EG متبوعاً بـ 27 رقماً"
          : "عنوان InstaPay أو رقم الموبايل المرتبط غير صحيح (مثال: name@instapay أو 010xxxxxxxx)";
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: msg,
        path: ["payoutDestination"],
      });
    }
  });

export const adminVendorKycReviewSchema = z
  .object({
    action: z.enum(["APPROVE", "REJECT"]),
    reason: z
      .string()
      .trim()
      .max(400)
      .optional()
      .nullable()
      .transform((v) => {
        const trimmed = v?.trim();
        return trimmed && trimmed.length > 0 ? trimmed : null;
      }),
  })
  .superRefine((val, ctx) => {
    if (val.action === "REJECT" && (!val.reason || val.reason.length < 5)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "يرجى كتابة سبب واضح للرفض (5 أحرف على الأقل)",
        path: ["reason"],
      });
    }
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
  receiptUrl: optionalSafeAssetUrl,
  notes: z.string().trim().max(400).optional(),
});

export const vendorProductCreateSchema = z.object({
  title: z.string().trim().min(3, "اسم المنتج مطلوب").max(160),
  titleEn: optionalEnText(160),
  categoryId: z.string().min(1, "القسم مطلوب"),
  gender: productGenderSchema.optional().default("UNISEX"),
  description: z.string().trim().min(10, "وصف المنتج مطلوب").max(2000),
  descriptionEn: optionalEnText(2000),
  basePrice: z.number().positive("السعر يجب أن يكون أكبر من صفر").max(500000),
  cutType: z.enum(["SLIM", "REGULAR", "OVERSIZED"]).optional(),
  sizeChartJson: z.string().min(2).max(4000).optional(),
  imageUrls: z.array(safeAssetUrl).max(10).optional(),
  variants: z
    .array(
      z.object({
        size: z.enum(["XS", "S", "M", "L", "XL", "XXL"]),
        colorName: z.string().trim().min(1, "اسم اللون مطلوب").max(60),
        colorHex: z
          .string()
          .regex(/^#[0-9a-fA-F]{6}$/, "كود اللون غير صحيح"),
        sku: z.string().trim().min(2, "كود SKU مطلوب").max(64),
        stockQuantity: z.number().int().min(0).max(100000),
        priceOverride: z.number().positive().max(500000).optional().nullable(),
        imageUrl: optionalSafeAssetUrl,
      })
    )
    .min(1, "يجب إضافة مقاس/لون واحد على الأقل")
    .max(50),
});

export const vendorVariantUpdateSchema = z.object({
  stockQuantity: z
    .number()
    .int()
    .min(0, "المخزون لا يمكن أن يكون سالباً")
    .max(100000, "الحد الأقصى للمخزون هو 100,000"),
  priceOverride: z
    .number()
    .positive("السعر يجب أن يكون أكبر من صفر")
    .max(500000, "السعر يتجاوز الحد المسموح")
    .optional()
    .nullable(),
});

export const vendorSettingsSchema = z.object({
  bio: z.string().trim().min(10),
  bioEn: optionalEnText(1500),
  returnPolicy: z.string().trim().min(5),
  returnPolicyEn: optionalEnText(1000),
  storeNameEn: optionalEnText(120),
  socialHandle: z
    .string()
    .trim()
    .max(200)
    .optional()
    .nullable()
    .transform((v) => {
      if (v === undefined) return undefined;
      const trimmed = v?.trim();
      if (!trimmed) return null;
      return normalizeSocialHandleForSave(trimmed) ?? "__INVALID__";
    })
    .refine(
      (v) => v === undefined || v === null || v !== "__INVALID__",
      "رابط أو اسم حساب إنستجرام / تيك توك غير صالح"
    ),
  freeShippingThreshold: z
    .number()
    .min(0, "حد الشحن المجاني لا يمكن أن يكون سالباً")
    .max(500000, "حد الشحن المجاني يتجاوز الحد المسموح")
    .optional()
    .nullable(),
  telegramChatId: z.string().trim().max(64).optional().nullable(),
  telegramNotificationsEnabled: z.boolean().optional(),
});

export const createPromoSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(3, "الكود يجب أن يكون 3 أحرف على الأقل")
      .max(24)
      .transform((v) => v.toUpperCase().replace(/\s+/g, "")),
    discountType: z.enum(["PERCENT", "FIXED"]),
    discountValue: z
      .number()
      .positive("قيمة الخصم يجب أن تكون موجبة")
      .max(500000, "قيمة الخصم تتجاوز الحد المسموح"),
    minOrderValue: z
      .number()
      .min(0, "الحد الأدنى للطلب لا يمكن أن يكون سالباً")
      .max(500000, "الحد الأدنى للطلب يتجاوز الحد المسموح")
      .default(0),
    maxUses: z.number().int().min(1).max(100000).optional().nullable(),
    vendorId: z.string().optional().nullable(),
  })
  .refine(
    (d) => d.discountType !== "PERCENT" || d.discountValue <= 100,
    { message: "نسبة الخصم لا يمكن أن تتجاوز 100%" }
  );

export const adminVendorUpdateSchema = z.object({
  status: z.enum(["PENDING", "APPROVED", "SUSPENDED"]).optional(),
  commissionRate: z.number().min(0).max(50).optional(),
  isVerified: z.boolean().optional(),
  telegramChatId: z.string().trim().max(64).optional().nullable(),
  telegramNotificationsEnabled: z.boolean().optional(),
});

export const adminVendorVerifySchema = z.object({
  isVerified: z.boolean(),
});

const categorySlugSchema = z
  .string()
  .trim()
  .min(2, "الرابط المختصر مطلوب")
  .max(80)
  .transform((s) =>
    s
      .toLowerCase()
      .replace(/\s+/g, "-")
      .replace(/[^a-z0-9-]/g, "")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
  )
  .refine((s) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s), {
    message: "الرابط المختصر يجب أن يحتوي على حروف إنجليزية وأرقام وشرطة فقط",
  });

export const adminCategoryCreateSchema = z.object({
  name: z.string().trim().min(2, "اسم القسم مطلوب").max(120),
  nameEn: optionalEnText(120),
  slug: categorySlugSchema,
  parentId: z.string().optional().nullable(),
});

export const adminCategoryUpdateSchema = z
  .object({
    id: z.string().trim().min(1, "معرف القسم مطلوب"),
    name: z.string().trim().min(2, "اسم القسم مطلوب").max(120).optional(),
    nameEn: z
      .string()
      .max(120, "النص الإنجليزي أطول من الحد المسموح")
      .optional()
      .nullable()
      .transform((v) => {
        if (v === undefined) return undefined;
        const trimmed = v?.trim();
        return trimmed && trimmed.length > 0 ? trimmed : null;
      }),
    slug: categorySlugSchema.optional(),
    parentId: z.string().trim().min(1).optional().nullable(),
  })
  .refine(
    (v) =>
      v.name !== undefined ||
      v.nameEn !== undefined ||
      v.slug !== undefined ||
      v.parentId !== undefined,
    { message: "لا توجد حقول للتحديث" }
  );

export const vendorOutfitCreateSchema = z.object({
  title: z.string().trim().min(3, "اسم الطقم مطلوب (3 أحرف على الأقل)").max(160),
  titleEn: optionalEnText(160),
  description: optionalEnText(2000),
  descriptionEn: optionalEnText(2000),
  gender: productGenderSchema.optional(),
  imageUrl: safeAssetUrl,
  bundlePrice: z.number().positive("سعر الطقم يجب أن يكون أكبر من صفر").max(500000),
  productIds: z
    .array(z.string().min(1))
    .min(2, "يجب اختيار قطعتين على الأقل للطقم")
    .max(6, "الحد الأقصى للقطع في الطقم هو 6 قطع")
    .refine((ids) => new Set(ids).size === ids.length, {
      message: "لا يمكن تكرار نفس القطعة داخل الطقم",
    }),
  isActive: z.boolean().optional(),
});

export const vendorOutfitUpdateSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "اسم الطقم مطلوب (3 أحرف على الأقل)")
    .max(160)
    .optional(),
  titleEn: optionalEnText(160),
  description: optionalEnText(2000),
  descriptionEn: optionalEnText(2000),
  gender: productGenderSchema.optional(),
  imageUrl: safeAssetUrl.optional(),
  bundlePrice: z
    .number()
    .positive("سعر الطقم يجب أن يكون أكبر من صفر")
    .max(500000)
    .optional(),
  productIds: z
    .array(z.string().min(1))
    .min(2, "يجب اختيار قطعتين على الأقل للطقم")
    .max(6, "الحد الأقصى للقطع في الطقم هو 6 قطع")
    .refine((ids) => new Set(ids).size === ids.length, {
      message: "لا يمكن تكرار نفس القطعة داخل الطقم",
    })
    .optional(),
  isActive: z.boolean().optional(),
});
