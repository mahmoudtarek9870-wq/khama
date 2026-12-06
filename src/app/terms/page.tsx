"use client";

import React from "react";
import { LegalPageShell, type LegalSection } from "@/components/LegalPageShell";

const TERMS_SECTIONS: LegalSection[] = [
  {
    titleAr: "طبيعة المنصة (وسيط سوق إلكتروني للمتاجر المصرية)",
    titleEn: "Marketplace Intermediary Role",
    paragraphsAr: [
      "مرسال (MERSAL) هي منصة سوق إلكتروني متعددة المتاجر (Multi-Vendor Marketplace) تربط المتسوقين في مصر بمتاجر وعلامات الملابس المصرية المحلية المستقلة.",
      "كل متجر مشارك على مرسال هو البائع المباشر والمسؤول قانونياً وتجارياً عن جودة خامات منتجاته، دقة جدول المقاسات والوصف، التغليف، وتنفيذ الطلبات وفق سياسة المتجر المعروضة على صفحته ووفق أحكام القانون المصري.",
    ],
    paragraphsEn: [
      "MERSAL operates as an Egyptian multi-vendor marketplace intermediary connecting shoppers with independent local Egyptian clothing brands.",
      "Each participating brand is the direct seller responsible for product quality, fabric accuracy, sizing specifications, packaging, and order fulfillment under its displayed store policy and Egyptian law.",
    ],
  },
  {
    titleAr: "الأهلية العمرية واستخدام الحساب",
    titleEn: "Eligibility & Age Requirement",
    paragraphsAr: [
      "يشترط لإنشاء حساب أو إتمام عمليات الشراء أو تقديم طلب فتح متجر أن يكون عمرك 18 عاماً على الأقل، أو أن يتم الاستخدام بموافقة وإشراف ولي الأمر القانوني وفقاً للقانون المصري.",
      "المستخدم مسؤول عن سرية بيانات الدخول وصحة رقم الموبايل والبريد الإلكتروني المسجلين بالحساب.",
    ],
    paragraphsEn: [
      "You must be at least 18 years old—or use the platform with explicit parent or legal guardian consent—to create an account, place orders, or apply as a merchant on MERSAL.",
      "You are responsible for maintaining account credential confidentiality and providing accurate Egyptian contact and delivery details.",
    ],
  },
  {
    titleAr: "الشفافية في الأسعار والشحن والدفع",
    titleEn: "Pricing, Shipping & Payment Transparency",
    paragraphsAr: [
      "تُعرض أسعار المنتجات وتكلفة الشحن الخاصة بكل متجر والمحافظة والخصومات بوضوح كامل في الحقيبة وصفحة إتمام الطلب قبل تأكيد الشراء، ولا تفرض مرسال أي رسوم خدمة خفية على المتسوقين.",
      "في حال الشراء من أكثر من متجر في طلب واحد، يتم احتساب تكلفة الشحن وشروط الشحن المجاني لكل متجر بشكل مستقل وواضح.",
    ],
    paragraphsEn: [
      "All product prices, per-brand shipping fees by governorate, and promo discounts are displayed transparently before order confirmation. MERSAL charges zero hidden buyer platform fees.",
      "When ordering items from multiple brands in one checkout, shipping fees and free-shipping thresholds apply per store transparently.",
    ],
  },
  {
    titleAr: "الاستخدام المحظور ومكافحة الاحتيال",
    titleEn: "Prohibited Conduct & Anti-Fraud Enforcement",
    paragraphsAr: [
      "يُحظر تماماً استخدام المنصة في أي سلوك احتيالي أو مسيء، ويحق لمرسال تعليق أو إغلاق الحسابات المخالفة فوراً لحماية المتسوقين والمتاجر:",
    ],
    paragraphsEn: [
      "To protect buyers and local brands, MERSAL strictly prohibits abusive or fraudulent activity and may suspend violating accounts:",
    ],
    bulletsAr: [
      "إرسال طلبات وهمية أو متعمدة الرفض عند الاستلام (COD)، أو رفع إيصالات تحويل مزيفة أو مكررة.",
      "نشر تقييمات مفبركة أو مسيئة أو استخدام برامج آلية لتعطيل المخزون أو أكواد الخصم.",
      "عرض أو بيع أي منتجات مقلدة أو غير مشروعة أو مخالفة للقانون المصري والآداب العامة.",
    ],
    bulletsEn: [
      "Placing fraudulent Cash-on-Delivery orders, repeated unjustified delivery rejections, or uploading forged payment transfer receipts.",
      "Submitting fake reviews, abusive text, or automated scripts to manipulate stock or promo codes.",
      "Listing counterfeit, unlawful, or prohibited merchandise under Egyptian law.",
    ],
  },
];

export default function TermsOfServicePage() {
  return (
    <LegalPageShell
      activePath="/terms"
      badgeAr="اتفاقية الاستخدام والتسوق"
      badgeEn="Platform Terms & Marketplace Rules"
      titleAr="الشروط والأحكام"
      titleEn="Terms of Service"
      updatedAr="آخر تحديث: ديسمبر 2026"
      updatedEn="Last Updated: December 2026"
      introAr="باستخدامك لمنصة مرسال أو إنشاء حساب أو إتمام طلب شراء أو تسجيل متجر، فإنك توافق على الالتزام بهذه الشروط والأحكام المنظمة للتعامل عبر السوق الإلكتروني."
      introEn="By creating an account, placing an order, or registering a brand store on MERSAL, you agree to these marketplace Terms of Service."
      sections={TERMS_SECTIONS}
    />
  );
}
