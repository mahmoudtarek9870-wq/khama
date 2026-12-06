"use client";

import React from "react";
import { LegalPageShell, type LegalSection } from "@/components/LegalPageShell";

const RETURNS_SECTIONS: LegalSection[] = [
  {
    titleAr: "حق الاستبدال والاسترجاع (قانون حماية المستهلك المصري)",
    titleEn: "14-Day Return & 30-Day Defect Rights (Egyptian Consumer Law)",
    paragraphsAr: [
      "تماشياً مع أحكام قانون حماية المستهلك المصري رقم 181 لسنة 2018، يحق للعميل طلب استبدال أو استرجاع المنتج وفق المدد التالية:",
    ],
    paragraphsEn: [
      "In alignment with Egyptian Consumer Protection Law No. 181 of 2018, shoppers are entitled to request returns or exchanges within these statutory windows:",
    ],
    bulletsAr: [
      "14 يوماً من تاريخ الاستلام: للاستبدال (تغيير مقاس أو لون) أو الاسترجاع بشرط أن يكون المنتج بحالته الأصلية تماماً، غير مستخدم، غير مغسول، مع وجود كافة التاجات والعبوة الأصلية.",
      "30 يوماً من تاريخ الاستلام: في حال وجود عيب صناعة واضح أو عدم مطابقة المنتج للمواصفات المعلنة على صفحة المنتج.",
      "المنتجات التي تتعلق بالاستخدام الشخصي المباشر غير قابلة للاسترجاع بعد فتحها حفاظاً على السلامة ما لم يكن بها عيب صناعة.",
    ],
    bulletsEn: [
      "14 Days from Delivery: For size/color exchanges or preference returns, provided the item is unused, unwashed, and in original packaging with all tags attached.",
      "30 Days from Delivery: If the product arrives with a manufacturing defect or materially differs from its listing specifications.",
      "Intimate/personal-wear items cannot be returned once opened for hygiene reasons unless defective.",
    ],
  },
  {
    titleAr: "آلية تقديم الطلب لكل متجر عبر «طلباتي»",
    titleEn: "How Per-Brand Requests Work via /orders",
    paragraphsAr: [
      "بما أن كل طلب قد يحتوي على قطع من أكثر من متجر محلي، تتم إدارة الاستبدال والاسترجاع لكل متجر على حدة مباشرة من صفحة «طلباتي»:",
    ],
    paragraphsEn: [
      "Because an order can include items from multiple local stores, return and exchange requests are tracked per brand directly from your Orders page (/orders):",
    ],
    bulletsAr: [
      "افتح صفحة طلباتي بعد تمام التوصيل واختر القطعة المطلوب استبدالها أو استرجاعها.",
      "حدد نوع الطلب (استبدال مقاس / استرجاع)، والمقاس البديل إن وجد، واكتب السبب بوضوح.",
      "تراجع إدارة المتجر الطلب خلال 24–48 ساعة عمل ويتم تنسيق مندوب الشحن للاستلام.",
    ],
    bulletsEn: [
      "Open /orders once your shipment is delivered and select the specific item to exchange or refund.",
      "Choose Exchange or Refund, specify the requested replacement size if applicable, and state the reason.",
      "The store reviews your request within 24–48 business hours and coordinates courier pickup.",
    ],
  },
  {
    titleAr: "مسؤولية مصاريف الشحن",
    titleEn: "Return Shipping Fee Responsibility",
    paragraphsAr: [
      "تتحدد تكلفة شحن الاسترجاع أو الاستبدال بعدالة تامة بناءً على سبب الطلب:",
    ],
    paragraphsEn: [
      "Return courier charges are allocated fairly based on the root cause:",
    ],
    bulletsAr: [
      "خطأ المتجر أو عيب الصناعة (قطعة تالفة، مقاس مرسل بالخطأ، لون مختلف): يتحمل المتجر كامل تكلفة شحن الاسترجاع أو الاستبدال دون أي رسوم على العميل.",
      "تغيير رغبة أو تفضيل العميل (مقاس مختلف بعد مطابقة المواصفات المعلنة): يتحمل العميل تكلفة الشحن الفعلي وفق سياسة المتجر.",
    ],
    bulletsEn: [
      "Merchant Fault or Defect (damaged garment, wrong item or wrong size dispatched): The brand covers 100% of return/exchange shipping costs.",
      "Buyer Preference / Fit Change (when the delivered item matches listing measurements): The buyer covers courier return shipping per the store's published policy.",
    ],
  },
  {
    titleAr: "طرق ومواعيد رد المبالغ",
    titleEn: "Refund Methods & Timelines",
    paragraphsAr: [
      "بمجرد استلام المتجر للقطعة المرتجعة والتأكد من حالتها، يتم رد المبلغ المستحق خلال 3 إلى 7 أيام عمل عبر إنستا باي (InstaPay) أو فودافون كاش (Vodafone Cash) أو نفس وسيلة الدفع المستخدمة عند الشراء.",
      "كما يمكن إلغاء الطلب ذاتياً من صفحة طلباتي قبل انتقاله لمرحلة «تم الشحن» دون الحاجة لإجراءات مرتجعات.",
    ],
    paragraphsEn: [
      "Once the brand receives and inspects the returned item, refunds are processed within 3–7 business days via InstaPay, Vodafone Cash, or the original payment channel.",
      "Orders that have not yet entered the Shipped stage can also be cancelled directly from /orders with automatic stock restoration.",
    ],
  },
];

export default function ReturnsPolicyPage() {
  return (
    <LegalPageShell
      activePath="/returns-policy"
      badgeAr="حماية المستهلك وحق الاستبدال"
      badgeEn="Egyptian Consumer Protection Aligned"
      titleAr="سياسة الاستبدال والاسترجاع"
      titleEn="Returns & Refunds Policy"
      updatedAr="آخر تحديث: ديسمبر 2026"
      updatedEn="Last Updated: December 2026"
      introAr="تلتزم مرسال ومتاجرها المشاركة بسياسة استبدال واسترجاع واضحة وعادلة متوافقة مع قانون حماية المستهلك المصري لحفظ حقوق المتسوق والمتجر."
      introEn="MERSAL and participating local brands uphold transparent return and exchange terms aligned with Egyptian Consumer Protection Law."
      sections={RETURNS_SECTIONS}
    />
  );
}
