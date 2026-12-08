import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { PRODUCTION_CATEGORIES } from "../scripts/seed-categories";
import { revalidateStorefrontPaths } from "../src/lib/revalidate-storefront";
import {
  DELETE as adminCategoriesDelete,
  PATCH as adminCategoriesPatch,
  POST as adminCategoriesPost,
} from "../src/app/api/admin/categories/route";
import { POST as forgotPasswordPost } from "../src/app/api/auth/forgot-password/route";
import {
  decodeRouteSlug,
  encodeRouteSlug,
  generateAsciiSlug,
  isSafeRouteSlug,
} from "../src/lib/slugs";
import { AR_DICTIONARY } from "../src/lib/i18n/ar";
import { EN_DICTIONARY } from "../src/lib/i18n/en";
import {
  SENTRY_DATA_COLLECTION,
  sanitizeSentryEvent,
  sanitizeSentryLog,
} from "../src/lib/sentry-privacy";
import { parseSocialHandle, normalizeSocialHandleForSave } from "../src/lib/social";
import {
  canGrantVerifiedBadge,
  getVendorVerificationReadiness,
} from "../src/lib/vendor-verification";
import {
  adminCategoryCreateSchema,
  adminCategoryUpdateSchema,
  adminVendorVerifySchema,
  vendorApplySchema,
  vendorSettingsSchema,
} from "../src/lib/validations";

test("parseSocialHandle & normalizeSocialHandleForSave clean URLs and @/URL glitches", () => {
  const igUrl = parseSocialHandle("https://www.instagram.com/mahmoudc_c/");
  assert.deepEqual(igUrl, {
    handle: "mahmoudc_c",
    display: "@mahmoudc_c",
    url: "https://www.instagram.com/mahmoudc_c/",
    platform: "instagram",
  });
  assert.equal(
    normalizeSocialHandleForSave("https://www.instagram.com/mahmoudc_c/?igsh=abc"),
    "@mahmoudc_c"
  );

  const glitched = parseSocialHandle("@ /https://www.instagram.com/mahmoudc_c/");
  assert.deepEqual(glitched, igUrl);
  assert.equal(
    normalizeSocialHandleForSave("@ /https://www.instagram.com/mahmoudc_c/"),
    "@mahmoudc_c"
  );

  const bareHandle = parseSocialHandle("@CairoStreet.eg");
  assert.deepEqual(bareHandle, {
    handle: "CairoStreet.eg",
    display: "@CairoStreet.eg",
    url: "https://www.instagram.com/CairoStreet.eg/",
    platform: "instagram",
  });

  const tiktok = parseSocialHandle("https://www.tiktok.com/@cairo.threads");
  assert.deepEqual(tiktok, {
    handle: "cairo.threads",
    display: "@cairo.threads",
    url: "https://www.tiktok.com/@cairo.threads",
    platform: "tiktok",
  });
  assert.equal(
    normalizeSocialHandleForSave("https://www.tiktok.com/@cairo.threads"),
    "https://www.tiktok.com/@cairo.threads"
  );

  assert.equal(parseSocialHandle("javascript:alert(1)"), null);
  assert.equal(parseSocialHandle("data:text/html,<script>"), null);
  assert.equal(parseSocialHandle(""), null);
  assert.equal(parseSocialHandle("   "), null);
});

test("vendorApplySchema & vendorSettingsSchema normalize socialHandle and validate KYC keys", () => {
  const kycKey = `kyc_${crypto.randomUUID()}.webp`;
  const validApply = vendorApplySchema.safeParse({
    storeName: "Mahmoud Closet",
    ownerName: "Mahmoud Adel",
    email: "mahmoud@mersal.eg",
    phone: "01012345678",
    pickupGovernorate: "Cairo",
    targetAudience: "MEN",
    socialHandle: "https://www.instagram.com/mahmoudc_c/",
    bio: "Local Egyptian streetwear brand crafting heavyweight essentials.",
    returnPolicy: "استبدال واسترجاع مجاني خلال 14 يوم من الاستلام.",
    kycNationalIdFrontUrl: kycKey,
    acceptedTerms: true,
  });
  assert.equal(validApply.success, true);
  if (validApply.success) {
    assert.equal(validApply.data.socialHandle, "@mahmoudc_c");
    assert.equal(validApply.data.kycNationalIdFrontUrl, kycKey);
  }

  const xssSocial = vendorApplySchema.safeParse({
    storeName: "Mahmoud Closet",
    ownerName: "Mahmoud Adel",
    email: "mahmoud@mersal.eg",
    phone: "01012345678",
    pickupGovernorate: "Cairo",
    targetAudience: "MEN",
    socialHandle: "javascript:alert(1)",
    bio: "Local Egyptian streetwear brand crafting heavyweight essentials.",
    returnPolicy: "استبدال واسترجاع مجاني خلال 14 يوم من الاستلام.",
    acceptedTerms: true,
  });
  assert.equal(xssSocial.success, false);

  const traversalKyc = vendorApplySchema.safeParse({
    storeName: "Mahmoud Closet",
    ownerName: "Mahmoud Adel",
    email: "mahmoud@mersal.eg",
    phone: "01012345678",
    pickupGovernorate: "Cairo",
    targetAudience: "MEN",
    socialHandle: "@mahmoudc_c",
    bio: "Local Egyptian streetwear brand crafting heavyweight essentials.",
    returnPolicy: "استبدال واسترجاع مجاني خلال 14 يوم من الاستلام.",
    kycNationalIdFrontUrl: "../../etc/passwd",
    acceptedTerms: true,
  });
  assert.equal(traversalKyc.success, false);

  const settingsValid = vendorSettingsSchema.safeParse({
    bio: "Local Egyptian streetwear brand crafted in Cairo.",
    returnPolicy: "استبدال واسترجاع مجاني خلال 14 يوم.",
    socialHandle: "https://www.instagram.com/mahmoudc_c/",
  });
  assert.equal(settingsValid.success, true);
  if (settingsValid.success) {
    assert.equal(settingsValid.data.socialHandle, "@mahmoudc_c");
  }
});

test("canGrantVerifiedBadge & getVendorVerificationReadiness enforce approval + KYC guardrails", () => {
  assert.equal(
    canGrantVerifiedBadge({
      status: "PENDING",
      kycNationalIdFrontUrl: `kyc_${crypto.randomUUID()}.webp`,
    }).ok,
    false
  );
  assert.equal(
    canGrantVerifiedBadge({
      status: "APPROVED",
      kycNationalIdFrontUrl: null,
    }).ok,
    false
  );
  assert.equal(
    canGrantVerifiedBadge({
      status: "APPROVED",
      kycNationalIdFrontUrl: `kyc_${crypto.randomUUID()}.webp`,
    }).ok,
    true
  );

  const readiness = getVendorVerificationReadiness({
    status: "APPROVED",
    kycNationalIdFrontUrl: `kyc_${crypto.randomUUID()}.webp`,
    logoUrl: "/api/brand-svg?kind=logo&name=TEST",
    bio: "Clean bio text for brand",
    socialHandle: "https://www.instagram.com/mahmoudc_c/",
    activeProductsCount: 3,
  });
  assert.equal(readiness.hasKycFront, true);
  assert.equal(readiness.hasLogoAndBio, true);
  assert.equal(readiness.hasValidSocial, true);
  assert.equal(readiness.parsedSocial?.display, "@mahmoudc_c");
  assert.equal(readiness.hasMinimumProducts, true);
  assert.equal(readiness.canVerify, true);

  const sparseReadiness = getVendorVerificationReadiness({
    status: "APPROVED",
    kycNationalIdFrontUrl: null,
    logoUrl: "/api/brand-svg?kind=logo&name=TEST",
    bio: "",
    socialHandle: "",
    activeProductsCount: 1,
  });
  assert.equal(sparseReadiness.hasKycFront, false);
  assert.equal(sparseReadiness.hasLogoAndBio, false);
  assert.equal(sparseReadiness.hasValidSocial, false);
  assert.equal(sparseReadiness.hasMinimumProducts, false);
  assert.equal(sparseReadiness.canVerify, false);

  assert.equal(adminVendorVerifySchema.safeParse({ isVerified: true }).success, true);
  assert.equal(adminVendorVerifySchema.safeParse({ isVerified: false }).success, true);
  assert.equal(adminVendorVerifySchema.safeParse({ isVerified: "yes" }).success, false);
});

test("admin and vendor dashboard routes remove demo switchers and wait on authLoading", () => {
  const root = process.cwd();
  const protectedPages = [
    "src/app/admin/page.tsx",
    "src/app/admin/finance/page.tsx",
    "src/app/vendor/page.tsx",
    "src/app/vendor/finance/page.tsx",
  ];
  const forbiddenLiterals = [
    "switchDemoRole",
    "التبديل إلى حساب الإدارة العليا",
    "للمعاينة الفورية",
    "كايرو ستريت",
    "نيل بيزكس",
    "سِتّي ستايل",
    "أوربان دنيم",
    "Switch to Demo Admin",
    "Switch to Demo Vendor",
  ];

  for (const rel of protectedPages) {
    const src = fs.readFileSync(path.join(root, rel), "utf8");
    assert.ok(src.includes("authLoading"), `${rel} must wait for authLoading`);
    assert.ok(
      src.includes("DashboardAuthSkeleton"),
      `${rel} must render DashboardAuthSkeleton during authLoading`
    );
    for (const bad of forbiddenLiterals) {
      assert.equal(
        src.includes(bad),
        false,
        `${rel} must not contain leftover demo UI "${bad}"`
      );
    }
  }

  const ordersSrc = fs.readFileSync(
    path.join(root, "src/app/orders/page.tsx"),
    "utf8"
  );
  assert.ok(ordersSrc.includes("authLoading"));
  assert.ok(ordersSrc.includes("demoSwitchEnabled &&"));

  const statesSrc = fs.readFileSync(
    path.join(root, "src/components/DashboardAccessStates.tsx"),
    "utf8"
  );
  assert.ok(statesSrc.includes("غير مصرح لك بالدخول لهذه الصفحة"));
  assert.ok(statesSrc.includes("You are not authorized to access this page"));
  assert.ok(statesSrc.includes("يرجى تسجيل الدخول للوصول إلى لوحة تحكم التاجر"));
  assert.ok(statesSrc.includes("Please sign in to access the Vendor Dashboard"));
});

test("forgot-password enforces CSRF & validation and removes generic enumeration copy", async () => {
  // Cross-origin CSRF blocked before DB access
  const csrfReq = new NextRequest("http://localhost:3000/api/auth/forgot-password", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "https://evil.example",
      "x-forwarded-for": "198.51.100.41",
    },
    body: JSON.stringify({ email: "user@example.com" }),
  });
  const csrfRes = await forgotPasswordPost(csrfReq);
  assert.equal(csrfRes.status, 403);

  // Invalid email rejected with 400 before DB access
  const badEmailReq = new NextRequest("http://localhost:3000/api/auth/forgot-password", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "http://localhost:3000",
      "x-forwarded-for": "198.51.100.42",
    },
    body: JSON.stringify({ email: "not-an-email" }),
  });
  const badEmailRes = await forgotPasswordPost(badEmailReq);
  assert.equal(badEmailRes.status, 400);

  // Bilingual feedback dictionary & UI source checks
  assert.equal(AR_DICTIONARY.forgotEmailNotFound, "هذا البريد غير مسجل لدينا");
  assert.equal(EN_DICTIONARY.forgotEmailNotFound, "This email is not registered");
  assert.equal(
    AR_DICTIONARY.forgotResetSent,
    "تم إرسال رابط استعادة كلمة المرور إلى بريدك الإلكتروني"
  );
  assert.equal(
    EN_DICTIONARY.forgotResetSent,
    "A password reset link has been sent to your email"
  );

  const authSrc = fs.readFileSync(
    path.join(process.cwd(), "src/app/auth/page.tsx"),
    "utf8"
  );
  const routeSrc = fs.readFileSync(
    path.join(process.cwd(), "src/app/api/auth/forgot-password/route.ts"),
    "utf8"
  );
  assert.equal(
    authSrc.includes("إذا كان هذا البريد مسجلاً لدينا، تم إرسال رابط استعادة كلمة المرور إليه."),
    false
  );
  assert.equal(
    routeSrc.includes("إذا كان البريد الإلكتروني مسجلاً لدينا"),
    false
  );
  assert.ok(routeSrc.includes("EMAIL_NOT_FOUND"));
});

test("default theme strictly uses light mode without prefers-color-scheme fallback", () => {
  const root = process.cwd();
  for (const rel of ["src/app/layout.tsx", "src/components/ThemeToggle.tsx"]) {
    const src = fs.readFileSync(path.join(root, rel), "utf8");
    assert.equal(
      src.includes("prefers-color-scheme"),
      false,
      `${rel} must not read prefers-color-scheme`
    );
    assert.equal(
      src.includes("matchMedia"),
      false,
      `${rel} must not attach matchMedia theme listeners`
    );
  }
  const layoutSrc = fs.readFileSync(
    path.join(root, "src/app/layout.tsx"),
    "utf8"
  );
  assert.ok(layoutSrc.includes('mode === "dark"'));
});

test("Sentry privacy config disables PII/cookies/headers and strips sensitive fields", () => {
  assert.equal(SENTRY_DATA_COLLECTION.userInfo, false);
  assert.equal(SENTRY_DATA_COLLECTION.cookies, false);
  assert.equal(SENTRY_DATA_COLLECTION.httpHeaders, false);
  assert.deepEqual(SENTRY_DATA_COLLECTION.httpBodies, []);
  assert.equal(SENTRY_DATA_COLLECTION.urlQueryParams, false);

  const sanitized = sanitizeSentryEvent({
    type: undefined,
    user: { id: "u1", email: "user@example.com", ip_address: "1.2.3.4" },
    request: {
      url: "https://mersal.eg/api/checkout",
      cookies: { khama_session: "secret" },
      headers: { authorization: "Bearer secret", cookie: "khama_session=secret" },
      data: { password: "secret" },
      query_string: "token=secret",
    },
    extra: {
      password: "123",
      kycNationalIdFrontUrl: "kyc_123.webp",
      payoutDestination: "user@instapay",
      phone: "01012345678",
      safeField: "ok",
    },
  });
  assert.equal("user" in sanitized, false);
  assert.equal(sanitized.request?.cookies, undefined);
  assert.equal(sanitized.request?.headers, undefined);
  assert.equal(sanitized.request?.data, undefined);
  assert.equal(sanitized.request?.query_string, undefined);
  assert.equal(sanitized.extra?.password, "[Filtered]");
  assert.equal(sanitized.extra?.kycNationalIdFrontUrl, "[Filtered]");
  assert.equal(sanitized.extra?.payoutDestination, "[Filtered]");
  assert.equal(sanitized.extra?.phone, "[Filtered]");
  assert.equal(sanitized.extra?.safeField, "ok");

  const scrubbedLog = sanitizeSentryLog({
    level: "info",
    message: "test",
    attributes: {
      token: "secret",
      orderCode: "MRS-1001",
    },
  });
  assert.equal(scrubbedLog.attributes?.token, "[Filtered]");
  assert.equal(scrubbedLog.attributes?.orderCode, "MRS-1001");

  const root = process.cwd();
  assert.equal(
    fs.existsSync(path.join(root, "src/app/sentry-example-page")),
    false
  );
  assert.equal(
    fs.existsSync(path.join(root, "src/app/api/sentry-example-api")),
    false
  );
  const gitignore = fs.readFileSync(path.join(root, ".gitignore"), "utf8");
  assert.ok(gitignore.includes(".env.sentry-build-plugin"));
});

test("production categories seed, validation schemas, admin CSRF & storefront wiring", async () => {
  assert.equal(PRODUCTION_CATEGORIES.length, 9);
  const slugs = PRODUCTION_CATEGORIES.map((c) => c.slug);
  assert.deepEqual(slugs, [
    "t-shirts",
    "hoodies",
    "pants",
    "sweatshirts",
    "jackets",
    "shirts",
    "sets",
    "shorts",
    "accessories",
  ]);
  assert.equal(new Set(slugs).size, 9);
  for (const cat of PRODUCTION_CATEGORIES) {
    assert.ok(cat.name.trim().length >= 2);
    assert.ok(cat.nameEn.trim().length >= 2);
  }

  const created = adminCategoryCreateSchema.safeParse({
    name: "أحذية جلدية",
    nameEn: "Leather Footwear",
    slug: "Leather Footwear",
    parentId: null,
  });
  assert.equal(created.success, true);
  if (created.success) {
    assert.equal(created.data.slug, "leather-footwear");
    assert.equal(created.data.nameEn, "Leather Footwear");
  }

  const invalidSlug = adminCategoryCreateSchema.safeParse({
    name: "قسم",
    slug: "تيشرت",
  });
  assert.equal(invalidSlug.success, false);

  const emptyUpdate = adminCategoryUpdateSchema.safeParse({ id: "cat_1" });
  assert.equal(emptyUpdate.success, false);

  const validUpdate = adminCategoryUpdateSchema.safeParse({
    id: "cat_1",
    nameEn: "",
    slug: "Streetwear",
  });
  assert.equal(validUpdate.success, true);
  if (validUpdate.success) {
    assert.equal(validUpdate.data.nameEn, null);
    assert.equal(validUpdate.data.slug, "streetwear");
    assert.equal(validUpdate.data.name, undefined);
  }

  // CSRF check before DB calls on POST / PATCH / DELETE
  for (const [method, handler] of [
    ["POST", adminCategoriesPost],
    ["PATCH", adminCategoriesPatch],
    ["DELETE", adminCategoriesDelete],
  ] as const) {
    const req = new NextRequest("http://localhost:3000/api/admin/categories?id=cat_1", {
      method,
      headers: {
        "Content-Type": "application/json",
        Origin: "https://evil.example",
      },
      body: method === "DELETE" ? undefined : JSON.stringify({ id: "cat_1", name: "Test" }),
    });
    const res = await handler(req);
    assert.equal(res.status, 403, `${method} /api/admin/categories must block cross-origin`);
  }

  const root = process.cwd();
  const categoriesApiSrc = fs.readFileSync(
    path.join(root, "src/app/api/categories/route.ts"),
    "utf8"
  );
  assert.ok(categoriesApiSrc.includes("no-store"));

  const adminCategoriesApiSrc = fs.readFileSync(
    path.join(root, "src/app/api/admin/categories/route.ts"),
    "utf8"
  );
  assert.ok(adminCategoriesApiSrc.includes("status: 409"));
  assert.ok(adminCategoriesApiSrc.includes("ADMIN_CATEGORY_UPDATE"));

  const vendorSrc = fs.readFileSync(
    path.join(root, "src/app/vendor/page.tsx"),
    "utf8"
  );
  assert.ok(vendorSrc.includes("editCategoryId"));
  assert.ok(vendorSrc.includes("refreshCategories"));

  const homeSrc = fs.readFileSync(
    path.join(root, "src/app/page.tsx"),
    "utf8"
  );
  assert.ok(homeSrc.includes("/shop?category="));
});

test("decodeRouteSlug & generateAsciiSlug handle Arabic URL slugs cleanly", () => {
  // Decodes percent-encoded Arabic slugs cleanly and falls back safely on malformed encoding
  assert.equal(
    decodeRouteSlug(
      " %D9%87%D9%88%D8%AF%D9%8A-%D8%A7%D8%B2%D8%B1%D9%82-cc4f6b "
    ),
    "هودي-ازرق-cc4f6b"
  );
  assert.equal(decodeRouteSlug("هودي-ازرق-cc4f6b"), "هودي-ازرق-cc4f6b");
  assert.equal(decodeRouteSlug("%E0%A4%A "), "%E0%A4%A");
  assert.equal(encodeRouteSlug("هودي-ازرق-cc4f6b"), "%D9%87%D9%88%D8%AF%D9%8A-%D8%A7%D8%B2%D8%B1%D9%82-cc4f6b");
  assert.equal(encodeRouteSlug("classic-hoodie-a1b2c3"), "classic-hoodie-a1b2c3");

  // Validation allows Unicode/Arabic while blocking traversal and control characters
  assert.equal(isSafeRouteSlug("هودي-ازرق-cc4f6b"), true);
  assert.equal(isSafeRouteSlug("classic-hoodie-a1b2c3"), true);
  assert.equal(isSafeRouteSlug("../etc/passwd"), false);
  assert.equal(isSafeRouteSlug("bad/slug"), false);
  assert.equal(isSafeRouteSlug("bad\\slug"), false);
  assert.equal(isSafeRouteSlug("bad\nslug"), false);
  assert.equal(isSafeRouteSlug(""), false);

  // New slug generation always outputs pure ASCII `[a-z0-9-]+`
  const asciiSlugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  const fromEn = generateAsciiSlug({
    englishText: "Heavyweight Hoodie & Zip!",
    primaryText: "هودي شتوي تقيل",
    fallbackPrefix: "hoodies",
  });
  assert.match(fromEn, /^heavyweight-hoodie-zip-[0-9a-f]{6}$/);
  assert.match(fromEn, asciiSlugPattern);

  const fromArabicOnly = generateAsciiSlug({
    englishText: null,
    primaryText: "هودي أزرق تقيل",
    fallbackPrefix: "hoodies",
  });
  assert.match(fromArabicOnly, /^hoodies-[0-9a-f]{6}$/);
  assert.match(fromArabicOnly, asciiSlugPattern);

  const brandArabicOnly = generateAsciiSlug({
    englishText: undefined,
    primaryText: "براند المعادي",
    fallbackPrefix: "brand",
  });
  assert.match(brandArabicOnly, /^brand-[0-9a-f]{6}$/);
  assert.match(brandArabicOnly, asciiSlugPattern);

  const outfitArabicOnly = generateAsciiSlug({
    englishText: "",
    primaryText: "طقم شتوي كامل",
    fallbackPrefix: "outfit",
  });
  assert.match(outfitArabicOnly, /^outfit-[0-9a-f]{6}$/);
  assert.match(outfitArabicOnly, asciiSlugPattern);

  // Ensure every [slug] page and API route decodes route params safely
  const root = process.cwd();
  for (const rel of [
    "src/app/product/[slug]/page.tsx",
    "src/app/api/products/[slug]/route.ts",
    "src/app/api/products/[slug]/reviews/route.ts",
    "src/app/brand/[slug]/page.tsx",
    "src/app/api/brands/[slug]/route.ts",
    "src/app/outfits/[slug]/page.tsx",
    "src/app/api/outfits/[slug]/route.ts",
  ]) {
    const src = fs.readFileSync(path.join(root, rel), "utf8");
    assert.ok(
      src.includes("decodeRouteSlug"),
      `${rel} must use decodeRouteSlug`
    );
    assert.ok(
      src.includes("isSafeRouteSlug"),
      `${rel} must validate slug with isSafeRouteSlug`
    );
  }
});

test("real-time product stock disables edge caching and revalidates mutated paths", () => {
  // Calling revalidateStorefrontPaths outside Next request scope must not throw
  revalidateStorefrontPaths({
    productSlugs: ["هودي-ازرق-cc4f6b", "classic-hoodie-a1b2c3"],
    vendorSlugs: ["brand-68849"],
    outfitSlugs: ["winter-outfit-a1b2c3"],
  });

  const root = process.cwd();
  for (const apiPath of [
    "src/app/api/products/[slug]/route.ts",
    "src/app/api/products/route.ts",
    "src/app/api/brands/[slug]/route.ts",
    "src/app/api/outfits/route.ts",
  ]) {
    const src = fs.readFileSync(path.join(root, apiPath), "utf8");
    assert.ok(
      src.includes("private, no-store, max-age=0"),
      `${apiPath} must disable shared/stale edge cache`
    );
    assert.equal(
      src.includes("s-maxage"),
      false,
      `${apiPath} must not set s-maxage on live inventory endpoints`
    );
  }

  for (const mutationRoute of [
    "src/app/api/vendor/variants/[id]/route.ts",
    "src/app/api/vendor/products/[id]/route.ts",
    "src/app/api/products/route.ts",
    "src/app/api/checkout/route.ts",
    "src/app/api/orders/[id]/cancel/route.ts",
    "src/app/api/admin/sub-orders/[id]/route.ts",
    "src/app/api/vendor/outfits/route.ts",
    "src/app/api/vendor/outfits/[id]/route.ts",
  ]) {
    const src = fs.readFileSync(path.join(root, mutationRoute), "utf8");
    assert.ok(
      src.includes("revalidateStorefrontPaths"),
      `${mutationRoute} must revalidate affected storefront paths`
    );
  }

  const productClientSrc = fs.readFileSync(
    path.join(root, "src/components/ProductDetailClient.tsx"),
    "utf8"
  );
  assert.ok(productClientSrc.includes("AbortController"));
  assert.ok(productClientSrc.includes('cache: "no-store"'));
  assert.ok(productClientSrc.includes("resolveNextSelectedSize"));
});
