"use client";

import React from "react";
import { LegalPageShell, type LegalSection } from "@/components/LegalPageShell";

const PRIVACY_SECTIONS: LegalSection[] = [
  {
    titleAr: "البيانات التي نجمعها ونستخدمها",
    titleEn: "Information We Collect & Use",
    paragraphsAr: [
      "تجمع منصة مرسال فقط البيانات اللازمة لإنشاء حسابك، تنفيذ طلبات الشراء، التنسيق مع المتاجر المصرية المشاركة وشركات الشحن، والتحقق من هوية المتاجر وفق القانون المصري.",
    ],
    paragraphsEn: [
      "MERSAL collects only the information necessary to operate your account, fulfill marketplace orders with participating Egyptian brands and couriers, and verify store onboarding.",
    ],
    bulletsAr: [
      "بيانات المتسوقين: الاسم الكامل، البريد الإلكتروني، رقم الموبايل المصري، عنوان التوصيل والمحافظة، وسجل الطلبات والمرتجعات.",
      "إيصالات التحويل: صور إيصالات إنستا باي وفودافون كاش التي ترفعها طوعاً تُحفظ في مخزن خاص لا يطّلع عليه إلا فريق المراجعة والحساب المرتبط بالطلب.",
      "مستندات توثيق المتاجر (KYC): صور البطاقة الشخصية أو السجل التجاري والبطاقة الضريبية تُحفظ في مساحة تخزين خاصة ومشفرة الصلاحيات، ولا تُعرض للعامة مطلقاً، ويقتصر الوصول إليها على صاحب المتجر وإدارة مرسال المصرّح لها.",
    ],
    bulletsEn: [
      "Shopper Account & Order Data: Full name, email address, Egyptian phone number, governorate and delivery address, and order/return history.",
      "Payment Transfer Receipts: Voluntarily uploaded InstaPay or Vodafone Cash receipts are stored in private access-controlled storage visible only to the order owner and authorized reviewers.",
      "Merchant KYC Documents: National ID, Commercial Register, and Tax Card files are stored in a private bucket with strict owner/admin authorization and never exposed on public CDN URLs.",
    ],
  },
  {
    titleAr: "ملفات الارتباط (Cookies) الأساسية فقط",
    titleEn: "Essential-Only Cookies & Local Preferences",
    paragraphsAr: [
      "تلتزم مرسال باستخدام ملفات الارتباط الأساسية والوظيفية فقط لتشغيل المنصة بأمان دون تتبع إعلاني:",
    ],
    paragraphsEn: [
      "MERSAL uses strictly essential and functional cookies/storage to operate the platform securely without third-party advertising trackers:",
    ],
    bulletsAr: [
      "ملفات ارتباط الجلسة والمصادقة (HttpOnly, SameSite) لحماية تسجيل الدخول والمصادقة الثنائية.",
      "تفضيلات الواجهة المحلية مثل اللغة (عربي / English)، المظهر (داكن / فاتح)، تفضيل الفئة، وحقيبة التسوق.",
      "لا نستخدم حالياً أي أدوات تتبع أو إعلانات طرف ثالث (Third-Party Ad SDKs).",
    ],
    bulletsEn: [
      "Authentication & security cookies (HttpOnly, SameSite) to protect signed-in sessions and 2FA flows.",
      "Local functional preferences for language (ar/en), theme mode (dark/light), shopping category preference, and cart state.",
      "No third-party advertising or cross-site tracking SDKs are currently active on MERSAL.",
    ],
  },
  {
    titleAr: "مشاركة البيانات والاحتفاظ بها",
    titleEn: "Data Sharing & Retention",
    paragraphsAr: [
      "لا تبيع مرسال أو تؤجر بياناتك الشخصية لأي جهة تسويقية. تُشارك بيانات التوصيل الأساسية (الاسم، الهاتف، العنوان) حصرياً مع المتجر صاحب الطلب وشركة الشحن لإتمام التسليم، ومع مزودي البنية التحتية السحابية والبريد الإلكتروني اللازمين لتشغيل الخدمة.",
    ],
    paragraphsEn: [
      "MERSAL never sells or rents your personal data. Essential delivery details (name, phone, address) are shared strictly with the fulfilling merchant and courier for order delivery, as well as core infrastructure providers (database, private storage, and transactional email).",
    ],
  },
  {
    titleAr: "حقوقك في الوصول والتعديل وحذف الحساب",
    titleEn: "Your Rights: Access, Correction & Account Deletion",
    paragraphsAr: [
      "يحق لك في أي وقت استعراض وتحديث بيانات حسابك أو تغيير كلمة المرور من صفحة الحساب، كما يمكنك تنفيذ حذف الحساب وإخفاء هويتك ذاتياً من قسم «حذف الحساب» بعد انتهاء أو إلغاء أي طلبات جارية.",
      "عند حذف الحساب يتم إخفاء بيانات التعريف الشخصية وإلغاء الجلسات والمصادقة وحذف المفضلة، مع الاحتفاظ بالسجلات المالية والضريبية المطلوبة قانونياً دون ربطها ببياناتك الشخصية.",
    ],
    paragraphsEn: [
      "You may view and update your profile or password anytime from your Account page, or use the self-service Delete Account option once no active in-progress orders remain.",
      "Upon account deletion, your personally identifiable data is anonymized, active sessions and saved wishlists are removed, while statutory order/financial records are preserved without personal identifiers.",
    ],
  },
];

export default function PrivacyPolicyPage() {
  return (
    <LegalPageShell
      activePath="/privacy"
      badgeAr="حماية البيانات والخصوصية"
      badgeEn="Data Protection & Privacy"
      titleAr="سياسة الخصوصية"
      titleEn="Privacy Policy"
      updatedAr="آخر تحديث: ديسمبر 2026"
      updatedEn="Last Updated: December 2026"
      introAr="توضح هذه السياسة كيفية جمع واستخدام وحماية بيانات العملاء والمتاجر على منصة مرسال وفق الضوابط المنظمة لحماية البيانات في جمهورية مصر العربية."
      introEn="This Privacy Policy explains how MERSAL collects, safeguards, and limits the use of shopper and merchant personal data in alignment with Egyptian data protection principles."
      sections={PRIVACY_SECTIONS}
    />
  );
}
