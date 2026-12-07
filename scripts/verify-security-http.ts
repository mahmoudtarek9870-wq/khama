import assert from "node:assert/strict";
import crypto from "node:crypto";
import fsSync from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { ProductSize } from "@prisma/client";
import {
  hashEmailOtpCode,
  hashOpaqueToken,
  hashPassword,
  hashPhoneOtpCode,
} from "../src/lib/auth";
import { prisma } from "../src/lib/prisma";
import { generateTotpCode } from "../src/lib/totp";

function readEnvSetting(key: string): string {
  if (process.env[key]) return process.env[key] as string;
  try {
    const raw = fsSync.readFileSync(".env", "utf8");
    const match = raw.match(new RegExp(`^${key}=(.*)$`, "m"));
    return match?.[1]?.trim().replace(/^["']|["']$/g, "") ?? "";
  } catch {
    return "";
  }
}

for (const envKey of [
  "SESSION_SECRET",
  "TELEGRAM_WEBHOOK_SECRET",
  "TOTP_ENCRYPTION_KEY",
]) {
  const val = readEnvSetting(envKey);
  if (val && !process.env[envKey]) {
    process.env[envKey] = val;
  }
}

const BASE = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";

class CookieJar {
  private cookies = new Map<string, string>();
  capture(res: Response) {
    const headers = res.headers.getSetCookie?.() ?? [];
    for (const h of headers) {
      const part = h.split(";")[0];
      if (!part) continue;
      const eq = part.indexOf("=");
      if (eq > 0) {
        this.cookies.set(part.slice(0, eq), part.slice(eq + 1));
      }
    }
  }
  header() {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join("; ");
  }
}

async function api(jar: CookieJar | null, urlPath: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (jar) {
    const c = jar.header();
    if (c) headers.set("cookie", c);
  }
  const res = await fetch(`${BASE}${urlPath}`, { ...init, headers });
  jar?.capture(res);
  const text = await res.text();
  let json: Record<string, unknown> | null = null;
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    json = { raw: text };
  }
  return { status: res.status, headers: res.headers, text, json };
}

async function loginAs(email: string, password = "khama123"): Promise<CookieJar> {
  const jar = new CookieJar();
  const res = await api(jar, "/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200, `Login failed for ${email}: ${res.text}`);
  return jar;
}

async function registerAndVerifyUser(
  jar: CookieJar,
  params: { name: string; email: string; phone: string; password: string },
  xForwardedFor?: string
): Promise<string> {
  const regHeaders: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (xForwardedFor) regHeaders["x-forwarded-for"] = xForwardedFor;
  const regRes = await api(jar, "/api/auth/register", {
    method: "POST",
    headers: regHeaders,
    body: JSON.stringify({ ...params, acceptedTerms: true }),
  });
  assert.equal(regRes.status, 201, `Register failed: ${regRes.text}`);
  assert.equal(
    (regRes.json as { requiresEmailVerification?: boolean }).requiresEmailVerification,
    true
  );
  assert.ok(!jar.header().includes("khama_session="), "Unverified user must NOT receive session");

  const otpRow = await prisma.emailOtp.findFirstOrThrow({
    where: {
      email: params.email.toLowerCase(),
      purpose: "VERIFY_EMAIL",
      consumedAt: null,
    },
    orderBy: { createdAt: "desc" },
  });
  const fixedCode = "654321";
  await prisma.emailOtp.update({
    where: { id: otpRow.id },
    data: { codeHash: hashEmailOtpCode(params.email, fixedCode) },
  });

  const verRes = await api(jar, "/api/auth/verify-email", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: params.email, code: fixedCode }),
  });
  assert.equal(verRes.status, 200, `Email verification failed: ${verRes.text}`);
  assert.ok(jar.header().includes("khama_session="), "Verified user must receive session");
  return (verRes.json as { user: { id: string } }).user.id;
}

async function run() {
  const testStartedAt = new Date();
  const createdProductIds: string[] = [];
  const createdOrderIds: string[] = [];
  const createdPromoIds: string[] = [];
  const createdUserIds: string[] = [];
  const createdUploadPaths: string[] = [];

  try {
    console.log("1️⃣ Verifying unauthenticated access returns 401...");
    for (const [method, endpoint] of [
      ["GET", "/api/vendor/dashboard"],
      ["POST", "/api/vendor/outfits"],
      ["GET", "/api/admin/orders"],
      ["POST", "/api/admin/finance/settle"],
      ["POST", "/api/checkout"],
      ["POST", "/api/upload"],
      ["PATCH", "/api/returns/nonexistent"],
      ["POST", "/api/products"],
    ] as const) {
      const r = await api(null, endpoint, { method });
      assert.equal(
        r.status,
        401,
        `Expected 401 on unauthenticated ${method} ${endpoint}, got ${r.status}`
      );
    }

    console.log("2️⃣ Verifying role escalation & demo-switch lock return 403 / 409...");
    const blockedDemo = await api(null, "/api/auth/demo-switch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "ADMIN" }),
    });
    assert.equal(blockedDemo.status, 403, "demo-switch must return 403 in production");

    const buyerJar = await loginAs("customer@khama.eg");
    for (const [method, endpoint] of [
      ["GET", "/api/vendor/dashboard"],
      ["POST", "/api/products"],
      ["GET", "/api/admin/orders"],
      ["POST", "/api/admin/promos"],
      ["PATCH", "/api/returns/nonexistent"],
    ] as const) {
      const r = await api(buyerJar, endpoint, { method });
      assert.equal(
        r.status,
        403,
        `Expected 403 for CUSTOMER calling ${method} ${endpoint}, got ${r.status}`
      );
    }

    // Customer cannot upload general product/outfit asset (must require purpose=receipt)
    const pngBytes = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "base64"
    );
    const buyerAssetFd = new FormData();
    buyerAssetFd.append(
      "file",
      new Blob([pngBytes], { type: "image/png" }),
      "asset.png"
    );
    const buyerAssetRes = await api(buyerJar, "/api/upload", {
      method: "POST",
      body: buyerAssetFd,
    });
    assert.equal(buyerAssetRes.status, 403);

    const cairoJar = await loginAs("cairo-street@khama.eg");
    for (const [method, endpoint] of [
      ["GET", "/api/admin/orders"],
      ["POST", "/api/admin/finance/settle"],
    ] as const) {
      const r = await api(cairoJar, endpoint, { method });
      assert.equal(
        r.status,
        403,
        `Expected 403 for VENDOR calling ${method} ${endpoint}, got ${r.status}`
      );
    }

    // Unauthenticated vendor application cannot hijack existing customer email
    const hijackApply = await api(null, "/api/vendors/apply", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        storeName: "Fake Store Takeover",
        ownerName: "Hijack Attacker",
        bio: "Attempting to hijack customer@khama.eg role cleanly",
        socialHandle: "@hijack",
        phone: "01012345678",
        pickupGovernorate: "Cairo",
        targetAudience: "UNISEX",
        returnPolicy: "14 days return policy test",
        email: "customer@khama.eg",
        acceptedTerms: true,
      }),
    });
    assert.equal(hijackApply.status, 409);

    console.log("3️⃣ Verifying cross-vendor & cross-customer IDOR protection...");
    const nileProduct = await prisma.product.findFirstOrThrow({
      where: { vendor: { slug: "nile-basics" }, isActive: true },
      select: { id: true, slug: true },
    });
    const nileOutfit = await prisma.outfit.findFirstOrThrow({
      where: { vendor: { slug: "nile-basics" }, isActive: true },
      select: { id: true },
    });

    const patchOtherProduct = await api(
      cairoJar,
      `/api/vendor/products/${nileProduct.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Tampered Title" }),
      }
    );
    assert.equal(patchOtherProduct.status, 403);

    const patchOtherOutfit = await api(
      cairoJar,
      `/api/vendor/outfits/${nileOutfit.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Tampered Outfit" }),
      }
    );
    assert.equal(patchOtherOutfit.status, 403);

    const deleteOtherOutfit = await api(
      cairoJar,
      `/api/vendor/outfits/${nileOutfit.id}`,
      { method: "DELETE" }
    );
    assert.equal(deleteOtherOutfit.status, 403);

    // Customer A cannot access Customer B's order items for return requests
    const youssefUser = await prisma.user.findUniqueOrThrow({
      where: { email: "youssef@khama.eg" },
      select: { id: true },
    });
    const youssefOrderItem = await prisma.orderItem.findFirst({
      where: { vendorOrder: { order: { customerId: youssefUser.id } } },
      select: { id: true, vendorOrderId: true },
    });
    if (youssefOrderItem) {
      const idorReturn = await api(buyerJar, "/api/returns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vendorOrderId: youssefOrderItem.vendorOrderId,
          orderItemId: youssefOrderItem.id,
          type: "REFUND",
          reason: "Trying IDOR access to Youssef order item",
        }),
      });
      assert.equal(idorReturn.status, 403);
    }

    console.log("4️⃣ Verifying ?debug_rank=1 access control & public secret redaction...");
    type BrandsDebugPayload = {
      debug_meta?: { sort_mode?: string };
      brands: Array<{ rank_debug?: unknown }>;
    };
    const guestDebug = await api(null, "/api/brands?debug_rank=1");
    assert.equal(guestDebug.status, 200);
    const guestBody = guestDebug.json as BrandsDebugPayload;
    assert.equal(guestBody.debug_meta, undefined);
    assert.equal(guestBody.brands[0]?.rank_debug, undefined);

    const buyerDebug = await api(buyerJar, "/api/brands?debug_rank=1");
    assert.equal((buyerDebug.json as BrandsDebugPayload).debug_meta, undefined);

    const vendorDebug = await api(cairoJar, "/api/brands?debug_rank=1");
    assert.equal((vendorDebug.json as BrandsDebugPayload).debug_meta, undefined);

    const adminJar = await loginAs("admin@khama.eg");
    const adminDebug = await api(adminJar, "/api/brands?debug_rank=1");
    assert.equal(adminDebug.status, 200);
    const adminBody = adminDebug.json as BrandsDebugPayload;
    assert.ok(adminBody.debug_meta?.sort_mode);
    assert.ok(adminBody.brands[0]?.rank_debug);

    const pubProd = await api(null, `/api/products/${nileProduct.slug}`);
    assert.equal(pubProd.status, 200);
    const vObj = (pubProd.json as { product: { vendor: Record<string, unknown> } })
      .product.vendor;
    assert.equal("telegramLinkToken" in vObj, false);
    assert.equal("telegramChatId" in vObj, false);
    assert.equal("commissionRate" in vObj, false);

    console.log("5️⃣ Verifying /api/upload rejects .svg & fake magic-byte PNG...");
    const svgFd = new FormData();
    svgFd.append(
      "file",
      new Blob(['<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'], {
        type: "image/svg+xml",
      }),
      "xss.svg"
    );
    const svgUp = await api(cairoJar, "/api/upload", { method: "POST", body: svgFd });
    assert.equal(svgUp.status, 400);

    const fakePngFd = new FormData();
    fakePngFd.append(
      "file",
      new Blob(["<html><script>alert(1)</script></html>"], {
        type: "image/png",
      }),
      "fake.png"
    );
    const fakePngUp = await api(cairoJar, "/api/upload", {
      method: "POST",
      body: fakePngFd,
    });
    assert.equal(fakePngUp.status, 400);

    const goodPngFd = new FormData();
    goodPngFd.append(
      "file",
      new Blob([pngBytes], { type: "image/png" }),
      "real.png"
    );
    const goodPngUp = await api(cairoJar, "/api/upload", {
      method: "POST",
      body: goodPngFd,
    });
    assert.equal(goodPngUp.status, 201);
    const uploadedUrl = (goodPngUp.json as { url: string }).url;
    createdUploadPaths.push(path.join(process.cwd(), "public", uploadedUrl));

    console.log("6️⃣ Verifying /api/brand-svg XSS escaping & sandbox CSP...");
    const svgPayload = encodeURIComponent('"><script>alert(1)</script>\'');
    const brandSvgRes = await api(
      null,
      `/api/brand-svg?kind=logo&name=${svgPayload}&subtitle=${svgPayload}`
    );
    assert.equal(brandSvgRes.status, 200);
    assert.equal(brandSvgRes.headers.get("x-content-type-options"), "nosniff");
    assert.ok(brandSvgRes.headers.get("content-security-policy")?.includes("sandbox"));
    assert.equal(brandSvgRes.text.toLowerCase().includes("<script"), false);

    console.log("7️⃣ Verifying /api/checkout validation, bad JSON 400, & live concurrent stock race...");
    const badJsonRes = await api(buyerJar, "/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad-json",
    });
    assert.equal(badJsonRes.status, 400);

    for (const q of [-1, 0, 1.5]) {
      const badQtyRes = await api(buyerJar, "/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: [{ variantId: "v1", quantity: q }],
          customerName: "سارة المنصور",
          customerPhone: "01012345678",
          shippingAddress: "14 شارع البرازيل",
          governorate: "Cairo",
          paymentMethod: "COD",
        }),
      });
      assert.equal(badQtyRes.status, 400);
    }

    // Live HTTP concurrent race on 1 stock item
    const cairoVendor = await prisma.vendor.findUniqueOrThrow({
      where: { slug: "cairo-street" },
      select: { id: true },
    });
    const cat = await prisma.category.findFirstOrThrow({ select: { id: true } });
    const raceSuffix = crypto.randomUUID().slice(0, 6);
    const raceProd = await prisma.product.create({
      data: {
        vendorId: cairoVendor.id,
        categoryId: cat.id,
        title: `منتج السباق الحي ${raceSuffix}`,
        slug: `live-race-${raceSuffix}`,
        description: "اختبار التزامن الحي على HTTP /api/checkout",
        basePrice: 600,
        sizeChartJson: "{}",
        isActive: true,
        variants: {
          create: [
            {
              size: ProductSize.L,
              colorName: "أسود",
              colorHex: "#141414",
              sku: `LIVERACE-${raceSuffix}`,
              stockQuantity: 1,
            },
          ],
        },
      },
      include: { variants: true },
    });
    createdProductIds.push(raceProd.id);
    const raceVariantId = raceProd.variants[0]!.id;

    const racePayload = JSON.stringify({
      items: [{ variantId: raceVariantId, quantity: 1 }],
      customerName: "سارة المنصور",
      customerPhone: "01012345678",
      shippingAddress: "14 شارع البرازيل، الزمالك",
      governorate: "Cairo",
      paymentMethod: "COD",
      paymentScope: "NONE",
    });

    const [rA, rB] = await Promise.all([
      api(buyerJar, "/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: racePayload,
      }),
      api(buyerJar, "/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: racePayload,
      }),
    ]);

    for (const r of [rA, rB]) {
      const ord = (r.json as { order?: { id?: string } } | null)?.order;
      if (r.status === 201 && ord?.id) {
        createdOrderIds.push(ord.id);
      }
    }

    const statuses = [rA.status, rB.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [201, 409]);

    const afterRaceVariant = await prisma.productVariant.findUniqueOrThrow({
      where: { id: raceVariantId },
      select: { stockQuantity: true },
    });
    assert.equal(afterRaceVariant.stockQuantity, 0);

    console.log("8️⃣ Verifying oversized/malformed x-mersal-affinity header stays 200...");
    const giantRes = await api(null, "/api/brands", {
      headers: {
        "x-mersal-affinity": JSON.stringify({ garbage: "x".repeat(9000) }),
        "x-mersal-cart": ",,,invalid-id,,,",
        "x-mersal-session": "../bad;drop-table$$$",
      },
    });
    assert.equal(giantRes.status, 200);
    assert.ok(Array.isArray((giantRes.json as { brands?: unknown[] })?.brands));

    console.log("9️⃣ Verifying login rate limiter returns 429 with Retry-After...");
    const probeIp = "198.51.100.77";
    let got429 = false;
    for (let i = 1; i <= 11; i++) {
      const attempt = await api(null, "/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": `${probeIp}, 10.0.0.1`,
        },
        body: JSON.stringify({
          email: "ratelimit-probe@khama.eg",
          password: "wrongpassword",
        }),
      });
      if (i <= 10) {
        assert.equal(attempt.status, 401);
      } else {
        assert.equal(attempt.status, 429);
        assert.ok(Number(attempt.headers.get("retry-after")) >= 1);
        got429 = true;
      }
    }
    assert.equal(got429, true);

    console.log("🔟 Verifying HTTP security headers & CSP on pages...");
    const homeRes = await api(null, "/");
    assert.equal(homeRes.status, 200);
    assert.equal(homeRes.headers.get("x-content-type-options"), "nosniff");
    assert.equal(homeRes.headers.get("x-frame-options"), "DENY");
    assert.equal(
      homeRes.headers.get("referrer-policy"),
      "strict-origin-when-cross-origin"
    );
    assert.ok(homeRes.headers.get("permissions-policy")?.includes("camera=()"));
    const csp = homeRes.headers.get("content-security-policy") ?? "";
    assert.equal(homeRes.headers.get("x-powered-by"), null);
    assert.ok(csp.includes("default-src 'self'"));
    assert.ok(csp.includes("img-src 'self' data: blob:"));
    assert.equal(csp.includes("img-src 'self' data: blob: https:"), false);
    assert.ok(csp.includes("object-src 'none'"));
    assert.ok(csp.includes("frame-ancestors 'none'"));

    console.log("1️⃣1️⃣ Verifying strict CSRF same-origin enforcement (403 on spoofed Origin/Referer)...");
    const evilOriginOrder = await api(buyerJar, "/api/checkout", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        origin: "https://evil.example",
      },
      body: JSON.stringify({ items: [] }),
    });
    assert.equal(evilOriginOrder.status, 403);

    const nullOriginWish = await api(buyerJar, "/api/wishlist", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        origin: "null",
      },
      body: JSON.stringify({ productId: nileProduct.id }),
    });
    assert.equal(nullOriginWish.status, 403);

    const evilRefAdmin = await api(adminJar, "/api/admin/promos", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        referer: "https://evil.example/csrf-attack",
      },
      body: JSON.stringify({
        code: "CSRFNOPE",
        discountType: "FIXED",
        discountValue: 10,
      }),
    });
    assert.equal(evilRefAdmin.status, 403);

    console.log("1️⃣2️⃣ Verifying strong password policy, change-password & logout-all tokenVersion revocation...");
    const suffix = crypto.randomUUID().slice(0, 6);
    const secEmail = `sec-user-${suffix}@khama.eg`;
    const secPhone = `0109${String(crypto.randomInt(1000000, 9999999))}`;

    const noConsentReg = await api(null, "/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "No Consent User",
        email: `noconsent-${suffix}@khama.eg`,
        phone: secPhone,
        password: "InitPass123",
      }),
    });
    assert.equal(noConsentReg.status, 400);

    const weakPwdReg = await api(null, "/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Security Test User",
        email: secEmail,
        phone: secPhone,
        password: "short",
        acceptedTerms: true,
      }),
    });
    assert.equal(weakPwdReg.status, 400);

    const jarA = new CookieJar();
    const secUserId = await registerAndVerifyUser(jarA, {
      name: "Security Test User",
      email: secEmail,
      phone: secPhone,
      password: "InitPass123",
    });
    createdUserIds.push(secUserId);

    const jarB = await loginAs(secEmail, "InitPass123");

    // Both cookies valid before change-password
    assert.equal((await api(jarB, "/api/orders")).status, 200);

    const chgRes = await api(jarA, "/api/auth/change-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        currentPassword: "InitPass123",
        newPassword: "RotatedPass456",
      }),
    });
    assert.equal(chgRes.status, 200);

    // jarA received rotated session cookie -> still authenticated
    assert.equal((await api(jarA, "/api/orders")).status, 200);
    // jarB holds stale tokenVersion -> revoked 401
    assert.equal((await api(jarB, "/api/orders")).status, 401);

    // logout-all revokes even current device jarA
    const logoutAllRes = await api(jarA, "/api/auth/logout-all", {
      method: "POST",
    });
    assert.equal(logoutAllRes.status, 200);
    assert.equal((await api(jarA, "/api/orders")).status, 401);

    console.log("1️⃣3️⃣ Verifying deactivated user enforcement (isActive=false) & identical login errors...");
    const activeJar = await loginAs(secEmail, "RotatedPass456");
    assert.equal((await api(activeJar, "/api/orders")).status, 200);

    await prisma.user.update({
      where: { id: secUserId },
      data: { isActive: false },
    });
    assert.equal((await api(activeJar, "/api/orders")).status, 401);

    const badEmailRes = await api(null, "/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "198.51.100.81",
      },
      body: JSON.stringify({ email: `missing-${suffix}@khama.eg`, password: "WrongPassword1" }),
    });
    const inactiveLoginRes = await api(null, "/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "198.51.100.82",
      },
      body: JSON.stringify({ email: secEmail, password: "RotatedPass456" }),
    });
    assert.equal(badEmailRes.status, 401);
    assert.equal(inactiveLoginRes.status, 401);
    assert.equal(
      (badEmailRes.json as { error: string }).error,
      (inactiveLoginRes.json as { error: string }).error
    );

    // Re-activate test user for promo & COD cap checks
    await prisma.user.update({
      where: { id: secUserId },
      data: { isActive: true },
    });
    const secCheckoutJar = await loginAs(secEmail, "RotatedPass456");

    console.log("1️⃣4️⃣ Verifying atomic maxUses promo code concurrency (2 checkouts, maxUses=1)...");
    const promoCodeStr = `SEC1${suffix.toUpperCase()}`;
    const createPromoRes = await api(adminJar, "/api/admin/promos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: promoCodeStr,
        discountType: "FIXED",
        discountValue: 50,
        minOrderValue: 100,
        maxUses: 1,
      }),
    });
    assert.equal(createPromoRes.status, 201);
    const promoId = (createPromoRes.json as { promo: { id: string } }).promo.id;
    createdPromoIds.push(promoId);

    const pSec = await prisma.product.create({
      data: {
        vendorId: cairoVendor.id,
        categoryId: cat.id,
        title: `منتج اختبار أمني ${suffix}`,
        slug: `sec-http-${suffix}`,
        description: "منتج اختبار لتزامن كود الخصم وحد الطلبات",
        basePrice: 500,
        sizeChartJson: "{}",
        isActive: true,
        variants: {
          create: [
            {
              size: ProductSize.M,
              colorName: "أسود",
              colorHex: "#141414",
              sku: `SECH-${suffix}`,
              stockQuantity: 25,
            },
          ],
        },
      },
      include: { variants: true },
    });
    createdProductIds.push(pSec.id);
    const pSecVariantId = pSec.variants[0]!.id;

    const checkoutWithPromo = (jar: CookieJar, name: string, phone: string) =>
      api(jar, "/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: name,
          customerPhone: phone,
          shippingAddress: "القاهرة - المعادي",
          governorate: "Cairo",
          paymentMethod: "COD",
          paymentScope: "NONE",
          promoCode: promoCodeStr,
          items: [{ variantId: pSecVariantId, quantity: 1 }],
        }),
      });

    // Verify unverified phone gets 403 PHONE_VERIFICATION_REQUIRED on COD, then verify secPhone cleanly
    const unverifiedCodAttempt = await checkoutWithPromo(
      secCheckoutJar,
      "Sec User One",
      secPhone
    );
    assert.equal(unverifiedCodAttempt.status, 403);
    assert.equal(
      (unverifiedCodAttempt.json as { code?: string }).code,
      "PHONE_VERIFICATION_REQUIRED"
    );

    const reqOtpRes = await api(secCheckoutJar, "/api/auth/phone/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: secPhone, purpose: "VERIFY_PHONE" }),
    });
    assert.equal(reqOtpRes.status, 200);

    // Immediate second request hits 60s cooldown 429
    const cooldownRes = await api(secCheckoutJar, "/api/auth/phone/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: secPhone, purpose: "VERIFY_PHONE" }),
    });
    assert.equal(cooldownRes.status, 429);

    const secOtpRec = await prisma.phoneOtp.findFirstOrThrow({
      where: { phone: secPhone, purpose: "VERIFY_PHONE", usedAt: null },
      orderBy: { createdAt: "desc" },
    });
    await prisma.phoneOtp.update({
      where: { id: secOtpRec.id },
      data: { codeHash: hashPhoneOtpCode(secPhone, "654321") },
    });
    const verifySecOtpRes = await api(secCheckoutJar, "/api/auth/phone/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phone: secPhone,
        code: "654321",
        purpose: "VERIFY_PHONE",
      }),
    });
    assert.equal(verifySecOtpRes.status, 200);

    const [promoRun1, promoRun2] = await Promise.all([
      checkoutWithPromo(secCheckoutJar, "Sec User One", secPhone),
      checkoutWithPromo(buyerJar, "Sara Buyer", "01012345678"),
    ]);
    for (const r of [promoRun1, promoRun2]) {
      const ordId = (r.json as { order?: { id?: string } } | null)?.order?.id;
      if (r.status === 201 && ordId) createdOrderIds.push(ordId);
    }
    const promoStatuses = [promoRun1.status, promoRun2.status].sort((a, b) => a - b);
    assert.deepEqual(
      promoStatuses,
      [201, 409],
      `Expected [201, 409] on concurrent maxUses=1 promo, got ${JSON.stringify(promoStatuses)}`
    );
    const promoAfter = await prisma.promoCode.findUniqueOrThrow({
      where: { id: promoId },
      select: { usedCount: true },
    });
    assert.equal(promoAfter.usedCount, 1);

    console.log("1️⃣5️⃣ Verifying anti-COD open-order cap (MAX_OPEN_COD_ORDERS=3 -> 4th returns 429)...");
    const codUserEmail = `cod-cap-${suffix}@khama.eg`;
    const codPhone = `0119${String(crypto.randomInt(1000000, 9999999))}`;
    const codJar = new CookieJar();
    const codUserId = await registerAndVerifyUser(codJar, {
      name: "COD Cap Probe",
      email: codUserEmail,
      phone: codPhone,
      password: "CodUserPass123",
    });
    createdUserIds.push(codUserId);
    await prisma.user.update({
      where: { id: codUserId },
      data: { phoneVerifiedAt: new Date() },
    });

    const placePlainCod = (jar: CookieJar, phone: string) =>
      api(jar, "/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: "COD Cap Probe",
          customerPhone: phone,
          shippingAddress: "الجيزة - الدقي",
          governorate: "Giza",
          paymentMethod: "COD",
          paymentScope: "NONE",
          items: [{ variantId: pSecVariantId, quantity: 1 }],
        }),
      });

    for (let i = 1; i <= 3; i++) {
      const codOk = await placePlainCod(codJar, codPhone);
      assert.equal(codOk.status, 201, `Expected COD #${i} to succeed, got ${codOk.status}: ${codOk.text}`);
      createdOrderIds.push((codOk.json as { order: { id: string } }).order.id);
    }
    const codBlocked = await placePlainCod(codJar, codPhone);
    assert.equal(codBlocked.status, 429, "4th open COD order must be rejected with 429");

    // Second user account using normalized +20 version of same phone is also blocked
    const altPhoneCod = await placePlainCod(secCheckoutJar, `+20 ${codPhone.slice(1)}`);
    assert.equal(altPhoneCod.status, 429, "Normalized phone tail across accounts must trigger COD cap 429");

    console.log("1️⃣6️⃣ Verifying upload raster sanitization strips trailing polyglot & serves /uploads headers...");
    const polyPng = Buffer.concat([
      pngBytes,
      Buffer.from("<script>alert('http-polyglot')</script>"),
    ]);
    const polyFd = new FormData();
    polyFd.append("file", new Blob([polyPng], { type: "image/png" }), "poly.png");
    const polyUpRes = await api(cairoJar, "/api/upload", {
      method: "POST",
      body: polyFd,
    });
    assert.equal(polyUpRes.status, 201);
    const polyUrl = (polyUpRes.json as { url: string }).url;
    assert.match(polyUrl, /\.webp$/i);
    const polyDiskPath = path.join(process.cwd(), "public", polyUrl);
    createdUploadPaths.push(polyDiskPath);
    const writtenDiskBytes = await fs.readFile(polyDiskPath);
    assert.equal(writtenDiskBytes.includes(Buffer.from("<script")), false);
    assert.equal(writtenDiskBytes.subarray(0, 4).toString("ascii"), "RIFF");
    assert.equal(writtenDiskBytes.subarray(8, 12).toString("ascii"), "WEBP");

    // Verify private receipt upload + strict access control (401/403/200 + sandbox CSP)
    const rcptFd = new FormData();
    rcptFd.append("purpose", "receipt");
    rcptFd.append("file", new Blob([polyPng], { type: "image/png" }), "receipt.png");
    const rcptUpRes = await api(buyerJar, "/api/upload", {
      method: "POST",
      body: rcptFd,
    });
    assert.equal(rcptUpRes.status, 201);
    const rcptJson = rcptUpRes.json as { url: string; key: string };
    assert.match(rcptJson.key, /^rcpt_[0-9a-f-]{36}\.webp$/i);
    assert.equal(rcptJson.url, `/api/receipts/file/${rcptJson.key}`);
    const privRcptPath = path.join(
      process.cwd(),
      "storage",
      "private-receipts",
      rcptJson.key
    );
    createdUploadPaths.push(privRcptPath, `${privRcptPath}.meta.json`);
    assert.equal((await api(null, rcptJson.url)).status, 401);
    assert.equal((await api(cairoJar, rcptJson.url)).status, 403);
    for (const authRcptJar of [buyerJar, adminJar]) {
      const rcptFileRes = await fetch(`${BASE}${rcptJson.url}`, {
        headers: { cookie: authRcptJar.header() },
      });
      assert.equal(rcptFileRes.status, 200);
      assert.equal(rcptFileRes.headers.get("content-security-policy"), "sandbox");
      assert.equal(rcptFileRes.headers.get("x-content-type-options"), "nosniff");
      assert.ok((rcptFileRes.headers.get("cache-control") ?? "").includes("no-store"));
      await rcptFileRes.arrayBuffer();
    }

    const staticUploadRes = await api(null, polyUrl);
    assert.equal(staticUploadRes.status, 200);
    assert.equal(staticUploadRes.headers.get("x-content-type-options"), "nosniff");
    assert.ok(staticUploadRes.headers.get("content-security-policy")?.includes("sandbox"));

    console.log("1️⃣7️⃣ Verifying webhook secret enforcement & admin-only AuditLog endpoint...");
    const unauthWebhook = await api(null, "/api/telegram/webhook", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: { chat: { id: 1 }, text: "/start" } }),
    });
    assert.equal(unauthWebhook.status, 401);

    const webhookSecret = readEnvSetting("TELEGRAM_WEBHOOK_SECRET");
    assert.ok(webhookSecret.length >= 16, "TELEGRAM_WEBHOOK_SECRET must be set in .env");
    const validWebhook = await api(null, "/api/telegram/webhook", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-telegram-bot-api-secret-token": webhookSecret,
      },
      body: JSON.stringify({}),
    });
    assert.equal(validWebhook.status, 200);

    // Failed admin login recorded cleanly in AuditLog
    const failedAdminRes = await api(null, "/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "198.51.100.89",
      },
      body: JSON.stringify({ email: "admin@khama.eg", password: "WrongAdminPassword1" }),
    });
    assert.equal(failedAdminRes.status, 401);

    assert.equal((await api(buyerJar, "/api/admin/audit-logs")).status, 403);
    assert.equal((await api(cairoJar, "/api/admin/audit-logs")).status, 403);
    const adminAuditRes = await api(adminJar, "/api/admin/audit-logs?limit=25");
    assert.equal(adminAuditRes.status, 200);
    const auditActions = (
      adminAuditRes.json as { logs: Array<{ action: string }> }
    ).logs.map((l) => l.action);
    assert.ok(auditActions.includes("ADMIN_PROMO_CREATE"));
    assert.ok(auditActions.includes("AUTH_ADMIN_LOGIN_FAILED"));

    console.log("1️⃣8️⃣ Verifying forgot-password email check, CSRF/rate limits, & one-time reset-password revocation...");
    const fpEmail = `fp-user-${suffix}@khama.eg`;
    const fpPhone = `0107${String(crypto.randomInt(1000000, 9999999))}`;
    const fpJar = new CookieJar();
    const fpUserId = await registerAndVerifyUser(fpJar, {
      name: "Forgot Reset Tester",
      email: fpEmail,
      phone: fpPhone,
      password: "OldResetPass123",
    });
    createdUserIds.push(fpUserId);

    // Cross-origin CSRF attempt rejected before touching DB
    const fpCsrfRes = await fetch(`${BASE}/api/auth/forgot-password`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://evil.example",
      },
      body: JSON.stringify({ email: fpEmail }),
    });
    assert.equal(fpCsrfRes.status, 403);

    // Non-existent email returns 404 EMAIL_NOT_FOUND
    const unknownEmail = `nonexistent-${suffix}@khama.eg`;
    const fpUnknownRes = await api(null, "/api/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: unknownEmail }),
    });
    assert.equal(fpUnknownRes.status, 404);
    assert.equal(
      (fpUnknownRes.json as { code?: string }).code,
      "EMAIL_NOT_FOUND"
    );

    // Existing active user returns 200 { ok: true, sent: true } and persists single-use token
    const fpKnownRes = await api(null, "/api/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: fpEmail }),
    });
    assert.equal(fpKnownRes.status, 200);
    assert.equal((fpKnownRes.json as { ok?: boolean }).ok, true);
    assert.equal((fpKnownRes.json as { sent?: boolean }).sent, true);

    // Per-email rate limiting remains enforced (5 requests / 15m -> 6th returns 429)
    for (let attempt = 1; attempt <= 4; attempt++) {
      const r = await api(null, "/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: unknownEmail }),
      });
      assert.equal(r.status, 404);
    }
    const fpRateLimited = await api(null, "/api/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: unknownEmail }),
    });
    assert.equal(fpRateLimited.status, 429);

    const generatedFpToken = await prisma.authToken.findFirst({
      where: { userId: fpUserId, purpose: "PASSWORD_RESET", usedAt: null },
    });
    assert.ok(generatedFpToken, "PASSWORD_RESET AuthToken hash must be stored");

    // Insert known raw token hash to exercise real HTTP /api/auth/reset-password consumption
    const rawResetToken = `reset-${crypto.randomBytes(24).toString("base64url")}`;
    await prisma.authToken.create({
      data: {
        userId: fpUserId,
        purpose: "PASSWORD_RESET",
        tokenHash: hashOpaqueToken(rawResetToken),
        expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      },
    });

    const resetWeakRes = await api(null, "/api/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: rawResetToken, newPassword: "weak" }),
    });
    assert.equal(resetWeakRes.status, 400);

    const resetOkRes = await api(null, "/api/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: rawResetToken,
        newPassword: "NewResetPass999",
      }),
    });
    assert.equal(resetOkRes.status, 200);

    // Pre-existing session cookie revoked via tokenVersion increment
    assert.equal((await api(fpJar, "/api/orders")).status, 401);

    // Replay reset token fails cleanly
    const replayResetRes = await api(null, "/api/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: rawResetToken,
        newPassword: "AnotherPass999",
      }),
    });
    assert.equal(replayResetRes.status, 400);

    await loginAs(fpEmail, "NewResetPass999");

    console.log("1️⃣9️⃣ Verifying vendor approval activation workflow & resend-activation RBAC...");
    const vendorEmail = `vendor-act-${suffix}@khama.eg`;
    const applyRes = await api(null, "/api/vendors/apply", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        storeName: `Brand Act ${suffix}`,
        ownerName: "Owner Test",
        email: vendorEmail,
        phone: `0106${String(crypto.randomInt(1000000, 9999999))}`,
        pickupGovernorate: "Cairo",
        targetAudience: "UNISEX",
        socialHandle: `@act_${suffix}`,
        bio: "Testing full vendor approval activation token workflow safely",
        returnPolicy: "14 days exchange with tags",
        acceptedTerms: true,
      }),
    });
    assert.equal(applyRes.status, 201);
    const createdVendorId = (applyRes.json as { vendor: { id: string } }).vendor.id;
    const vendorUser = await prisma.user.findUniqueOrThrow({
      where: { email: vendorEmail },
      select: { id: true, mustSetPassword: true },
    });
    createdUserIds.push(vendorUser.id);
    assert.equal(vendorUser.mustSetPassword, true);

    // Before approval / password setup, vendor cannot authenticate
    const unactivatedLogin = await api(null, "/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: vendorEmail, password: "AnyPassword123" }),
    });
    assert.equal(unactivatedLogin.status, 401);

    // Non-admin blocked from resend-activation
    const buyerResend = await api(
      buyerJar,
      `/api/admin/vendors/${createdVendorId}/resend-activation`,
      { method: "POST" }
    );
    assert.equal(buyerResend.status, 403);

    // Admin approves pending store -> issues VENDOR_ACTIVATION token & keeps isVerified decoupled (false)
    const approveRes = await api(adminJar, `/api/admin/vendors/${createdVendorId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "APPROVED" }),
    });
    assert.equal(approveRes.status, 200);
    assert.equal(
      (approveRes.json as { vendor: { isVerified: boolean } }).vendor.isVerified,
      false,
      "Approving a vendor store must leave isVerified=false by default"
    );

    // Verification guardrail blocks granting Verified Store badge before National ID is uploaded
    const blockedVerifyBeforeKyc = await api(
      adminJar,
      `/api/admin/vendors/${createdVendorId}/verify`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isVerified: true }),
      }
    );
    assert.equal(blockedVerifyBeforeKyc.status, 400);

    const firstActivationTok = await prisma.authToken.findFirst({
      where: { userId: vendorUser.id, purpose: "VENDOR_ACTIVATION", usedAt: null },
    });
    assert.ok(firstActivationTok, "Admin approval must generate VENDOR_ACTIVATION token");

    // Admin resends activation -> invalidates previous token and creates a fresh one
    const resendOk = await api(
      adminJar,
      `/api/admin/vendors/${createdVendorId}/resend-activation`,
      { method: "POST" }
    );
    assert.equal(resendOk.status, 200);
    const oldAfterResend = await prisma.authToken.findUniqueOrThrow({
      where: { id: firstActivationTok.id },
      select: { usedAt: true },
    });
    assert.ok(oldAfterResend.usedAt !== null);

    // Complete vendor activation with controlled token hash
    const rawActivationToken = `act-${crypto.randomBytes(24).toString("base64url")}`;
    await prisma.authToken.create({
      data: {
        userId: vendorUser.id,
        purpose: "VENDOR_ACTIVATION",
        tokenHash: hashOpaqueToken(rawActivationToken),
        expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000),
      },
    });
    const actComplete = await api(null, "/api/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: rawActivationToken,
        newPassword: "VendorActivePass88",
      }),
    });
    assert.equal(actComplete.status, 200);
    const newVendorJar = await loginAs(vendorEmail, "VendorActivePass88");

    // Subsequent resend rejected once password is already set
    const resendAfterActive = await api(
      adminJar,
      `/api/admin/vendors/${createdVendorId}/resend-activation`,
      { method: "POST" }
    );
    assert.equal(resendAfterActive.status, 400);

    console.log("2️⃣0️⃣ Verifying Admin TOTP 2FA setup, challenge isolation, backup-code burn, and disable...");
    const secAdminEmail = `sec-admin-${suffix}@khama.eg`;
    const secAdmin = await prisma.user.create({
      data: {
        name: "Ephemeral Sec Admin",
        email: secAdminEmail,
        phone: `0105${String(crypto.randomInt(1000000, 9999999))}`,
        passwordHash: hashPassword("AdminTwoFa123"),
        role: "ADMIN",
        emailVerifiedAt: new Date(),
        phoneVerifiedAt: new Date(),
      },
    });
    createdUserIds.push(secAdmin.id);

    const secAdminJar = await loginAs(secAdminEmail, "AdminTwoFa123");
    const staleAdminJar = await loginAs(secAdminEmail, "AdminTwoFa123");

    const badSetup = await api(secAdminJar, "/api/admin/2fa/setup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword: "WrongPassword1" }),
    });
    assert.equal(badSetup.status, 401);

    const setupOk = await api(secAdminJar, "/api/admin/2fa/setup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword: "AdminTwoFa123" }),
    });
    assert.equal(setupOk.status, 200);
    const setupJson = setupOk.json as {
      qrSvgDataUrl: string;
      manualKey: string;
    };
    assert.ok(setupJson.qrSvgDataUrl.startsWith("data:image/svg+xml;base64,"));
    assert.ok(setupJson.manualKey.length >= 32);

    const storedAfterSetup = await prisma.user.findUniqueOrThrow({
      where: { id: secAdmin.id },
      select: { twoFactorEnabled: true, twoFactorSecretEnc: true },
    });
    assert.equal(storedAfterSetup.twoFactorEnabled, false);
    assert.ok(storedAfterSetup.twoFactorSecretEnc?.startsWith("v1:"));
    assert.equal(
      storedAfterSetup.twoFactorSecretEnc?.includes(setupJson.manualKey),
      false
    );

    const badEnable = await api(secAdminJar, "/api/admin/2fa/enable", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: "000000" }),
    });
    assert.equal(badEnable.status, 400);

    const enableOk = await api(secAdminJar, "/api/admin/2fa/enable", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: generateTotpCode(setupJson.manualKey) }),
    });
    assert.equal(enableOk.status, 200);
    const backupCodes = (enableOk.json as { backupCodes: string[] }).backupCodes;
    assert.equal(backupCodes.length, 8);

    // Enabling 2FA rotated tokenVersion -> stale session revoked 401, active jar remains authenticated
    assert.equal((await api(staleAdminJar, "/api/admin/audit-logs")).status, 401);
    assert.equal((await api(secAdminJar, "/api/admin/audit-logs")).status, 200);

    // Full login now stops at 2FA challenge without granting session access
    const challengeJar = new CookieJar();
    const login2faRes = await api(challengeJar, "/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: secAdminEmail, password: "AdminTwoFa123" }),
    });
    assert.equal(login2faRes.status, 200);
    assert.equal(
      (login2faRes.json as { requiresTwoFactor?: boolean }).requiresTwoFactor,
      true
    );
    assert.equal((await api(challengeJar, "/api/admin/audit-logs")).status, 401);

    const bad2faVerify = await api(challengeJar, "/api/auth/2fa/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: "000000" }),
    });
    assert.equal(bad2faVerify.status, 401);

    const ok2faVerify = await api(challengeJar, "/api/auth/2fa/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: generateTotpCode(setupJson.manualKey) }),
    });
    assert.equal(ok2faVerify.status, 200);
    assert.equal((await api(challengeJar, "/api/admin/audit-logs")).status, 200);

    // Single-use backup code login & burn
    const backupJar = new CookieJar();
    const loginBackupChallenge = await api(backupJar, "/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: secAdminEmail, password: "AdminTwoFa123" }),
    });
    assert.equal(loginBackupChallenge.status, 200);
    const backupOk = await api(backupJar, "/api/auth/2fa/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: backupCodes[0]! }),
    });
    assert.equal(backupOk.status, 200);
    assert.equal((backupOk.json as { usedBackupCode?: boolean }).usedBackupCode, true);

    const replayBackupJar = new CookieJar();
    await api(replayBackupJar, "/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: secAdminEmail, password: "AdminTwoFa123" }),
    });
    const backupReplayRes = await api(replayBackupJar, "/api/auth/2fa/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: backupCodes[0]! }),
    });
    assert.equal(backupReplayRes.status, 401);

    // Disable 2FA cleanly
    const disableRes = await api(challengeJar, "/api/admin/2fa/disable", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        currentPassword: "AdminTwoFa123",
        code: generateTotpCode(setupJson.manualKey),
      }),
    });
    assert.equal(disableRes.status, 200);
    const afterDisable = await prisma.user.findUniqueOrThrow({
      where: { id: secAdmin.id },
      select: { twoFactorEnabled: true, twoFactorSecretEnc: true },
    });
    assert.equal(afterDisable.twoFactorEnabled, false);
    assert.equal(afterDisable.twoFactorSecretEnc, null);

    console.log("2️⃣1️⃣ Verifying Phone OTP restricts LOGIN, requires auth for VERIFY_PHONE, and enforces lockout + 5/15m cap...");
    const otpPhone = `0128${String(crypto.randomInt(1000000, 9999999))}`;
    const otpUserEmail = `otp-verify-${suffix}@khama.eg`;

    // Unauthenticated callers are always blocked (401) regardless of purpose
    const loginPurposeUnauth = await api(null, "/api/auth/phone/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: otpPhone, purpose: "LOGIN" }),
    });
    assert.equal(loginPurposeUnauth.status, 401);

    // Unauthenticated VERIFY_PHONE must return 401
    const unauthPhoneReq = await api(null, "/api/auth/phone/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: otpPhone, purpose: "VERIFY_PHONE" }),
    });
    assert.equal(unauthPhoneReq.status, 401);

    const otpVerifyJar = new CookieJar();
    const otpUserId = await registerAndVerifyUser(otpVerifyJar, {
      name: "In-Account Phone Verifier",
      email: otpUserEmail,
      phone: otpPhone,
      password: "PhoneVerifyPass123",
    });
    createdUserIds.push(otpUserId);

    // Even when authenticated, purpose: "LOGIN" must be rejected with 400
    const loginPurposeAuth = await api(otpVerifyJar, "/api/auth/phone/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: otpPhone, purpose: "LOGIN" }),
    });
    assert.equal(loginPurposeAuth.status, 400);

    const badPhoneRes = await api(otpVerifyJar, "/api/auth/phone/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: "01999999999", purpose: "VERIFY_PHONE" }),
    });
    assert.equal(badPhoneRes.status, 400);

    const otpReq1 = await api(otpVerifyJar, "/api/auth/phone/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phone: `+20 ${otpPhone.slice(1)}`,
        purpose: "VERIFY_PHONE",
      }),
    });
    assert.equal(otpReq1.status, 200);
    assert.equal((otpReq1.json as { phone?: string }).phone, otpPhone);

    // 5 wrong attempts lock out the OTP code cleanly
    const createdOtpRow = await prisma.phoneOtp.findFirstOrThrow({
      where: { phone: otpPhone, purpose: "VERIFY_PHONE", usedAt: null },
      orderBy: { createdAt: "desc" },
    });
    await prisma.phoneOtp.update({
      where: { id: createdOtpRow.id },
      data: { codeHash: hashPhoneOtpCode(otpPhone, "112233") },
    });
    for (let a = 1; a <= 5; a++) {
      const badTry = await api(otpVerifyJar, "/api/auth/phone/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: otpPhone,
          code: "000000",
          purpose: "VERIFY_PHONE",
        }),
      });
      assert.equal(badTry.status, 401);
    }
    const afterLockout = await api(otpVerifyJar, "/api/auth/phone/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phone: otpPhone,
        code: "112233",
        purpose: "VERIFY_PHONE",
      }),
    });
    assert.equal(afterLockout.status, 400, "Locked OTP must reject even the real code");

    // Verify real in-account VERIFY_PHONE sets phoneVerifiedAt cleanly
    await prisma.phoneOtp.create({
      data: {
        phone: otpPhone,
        userId: otpUserId,
        purpose: "VERIFY_PHONE",
        codeHash: hashPhoneOtpCode(otpPhone, "998877"),
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
        createdAt: new Date(Date.now() - 2 * 60 * 1000),
      },
    });
    const otpVerifyOk = await api(otpVerifyJar, "/api/auth/phone/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phone: otpPhone,
        code: "998877",
        purpose: "VERIFY_PHONE",
      }),
    });
    assert.equal(otpVerifyOk.status, 200);
    assert.ok(
      (otpVerifyOk.json as { user?: { phoneVerifiedAt?: string | null } }).user
        ?.phoneVerifiedAt
    );

    // 5 OTPs per 15m rolling quota enforced
    await prisma.phoneOtp.createMany({
      data: Array.from({ length: 3 }, (_, idx) => ({
        phone: otpPhone,
        userId: otpUserId,
        purpose: "VERIFY_PHONE",
        codeHash: `dummy-cap-${idx}`,
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
        createdAt: new Date(Date.now() - (idx + 2) * 70 * 1000),
      })),
    });
    const quotaHit = await api(otpVerifyJar, "/api/auth/phone/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: otpPhone, purpose: "VERIFY_PHONE" }),
    });
    assert.equal(quotaHit.status, 429);

    console.log("2️⃣2️⃣ Verifying Google OAuth fail-safe / invalid state / open-redirect protections...");
    const mePublic = await api(null, "/api/auth/me");
    assert.equal(mePublic.status, 200);
    assert.equal(typeof (mePublic.json as { googleOAuthEnabled?: boolean }).googleOAuthEnabled, "boolean");

    const googleInitRes = await fetch(`${BASE}/api/auth/google?returnTo=https://evil.example`, {
      redirect: "manual",
    });
    assert.equal([302, 503].includes(googleInitRes.status), true);

    const googleCbBadState = await fetch(
      `${BASE}/api/auth/google/callback?code=bad&state=spoofed`,
      { redirect: "manual" }
    );
    assert.equal(googleCbBadState.status, 302);
    const cbLoc = googleCbBadState.headers.get("location") ?? "";
    assert.ok(cbLoc.includes("/auth?oauth_error="), `Expected safe /auth redirect, got ${cbLoc}`);

    console.log("2️⃣3️⃣ Verifying PATCH /api/auth/preferences auth, CSRF, Zod validation & persistence...");
    const prefUnauth = await api(null, "/api/auth/preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shoppingPreference: "MEN" }),
    });
    assert.equal(prefUnauth.status, 401);

    const prefJar = await loginAs("customer@khama.eg");
    const prefCrossOrigin = await api(prefJar, "/api/auth/preferences", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://evil.example",
      },
      body: JSON.stringify({ shoppingPreference: "MEN" }),
    });
    assert.equal(prefCrossOrigin.status, 403);

    const prefInvalid = await api(prefJar, "/api/auth/preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shoppingPreference: "KIDS" }),
    });
    assert.equal(prefInvalid.status, 400);

    const prefSetMen = await api(prefJar, "/api/auth/preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shoppingPreference: "MEN" }),
    });
    assert.equal(prefSetMen.status, 200);
    assert.equal(
      (prefSetMen.json as { shoppingPreference?: string }).shoppingPreference,
      "MEN"
    );

    const meAfterPref = await api(prefJar, "/api/auth/me");
    assert.equal(meAfterPref.status, 200);
    assert.equal(
      (meAfterPref.json as { user?: { shoppingPreference?: string } }).user
        ?.shoppingPreference,
      "MEN"
    );

    // Restore default ALL preference so seeded customer remains neutral
    const prefRestoreAll = await api(prefJar, "/api/auth/preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shoppingPreference: "ALL" }),
    });
    assert.equal(prefRestoreAll.status, 200);

    console.log("2️⃣4️⃣ Verifying Email Verification OTP lifecycle + login by Email OR Egyptian Phone Number...");
    const phEmail = `phone-login-${suffix}@khama.eg`;
    const phLocal = `0108${String(crypto.randomInt(1000000, 9999999))}`;
    const phIntl = `+20 ${phLocal.slice(1, 4)} ${phLocal.slice(4, 7)} ${phLocal.slice(7)}`;
    const phArabicDigits = phLocal.replace(/\d/g, (d) =>
      String.fromCharCode(0x0660 + Number(d))
    );
    const phPass = "PhonePass123";

    const phRegJar = new CookieJar();
    const phReg = await api(phRegJar, "/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Phone Login User",
        email: phEmail,
        phone: phIntl,
        password: phPass,
        acceptedTerms: true,
      }),
    });
    assert.equal(phReg.status, 201);
    assert.equal(
      (phReg.json as { requiresEmailVerification?: boolean }).requiresEmailVerification,
      true
    );
    assert.ok(!phRegJar.header().includes("khama_session="));
    const phCreatedUser = (phReg.json as { user: { id: string; phone: string } }).user;
    assert.equal(phCreatedUser.phone, phLocal);
    createdUserIds.push(phCreatedUser.id);

    // Duplicate phone registration must be rejected with 409
    const dupPhoneReg = await api(null, "/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Duplicate Phone",
        email: `dup-${suffix}@khama.eg`,
        phone: phLocal,
        password: phPass,
        acceptedTerms: true,
      }),
    });
    assert.equal(dupPhoneReg.status, 409);

    // Unverified user cannot log in yet -> 403 EMAIL_VERIFICATION_REQUIRED
    const unverifiedLogin = await api(null, "/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: phEmail, password: phPass }),
    });
    assert.equal(unverifiedLogin.status, 403);
    assert.equal(
      (unverifiedLogin.json as { code?: string }).code,
      "EMAIL_VERIFICATION_REQUIRED"
    );

    // Resend immediately hits 60s cooldown -> 429
    const resendCooldown = await api(null, "/api/auth/verify-email/resend", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: phEmail }),
    });
    assert.equal(resendCooldown.status, 429);

    // 5 wrong email OTP attempts lock out the code cleanly
    const emailOtpRow1 = await prisma.emailOtp.findFirstOrThrow({
      where: { email: phEmail, purpose: "VERIFY_EMAIL", consumedAt: null },
      orderBy: { createdAt: "desc" },
    });
    await prisma.emailOtp.update({
      where: { id: emailOtpRow1.id },
      data: { codeHash: hashEmailOtpCode(phEmail, "224466") },
    });
    for (let a = 1; a <= 5; a++) {
      const badEmailTry = await api(null, "/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: phEmail, code: "000000" }),
      });
      assert.equal(badEmailTry.status, 401);
    }
    const emailLocked = await api(null, "/api/auth/verify-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: phEmail, code: "224466" }),
    });
    assert.equal(emailLocked.status, 400);

    // Fresh Email OTP verifies account and issues khama_session immediately
    await prisma.emailOtp.create({
      data: {
        userId: phCreatedUser.id,
        email: phEmail,
        purpose: "VERIFY_EMAIL",
        codeHash: hashEmailOtpCode(phEmail, "778899"),
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      },
    });
    const emailVerOk = await api(phRegJar, "/api/auth/verify-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: phEmail, code: "778899" }),
    });
    assert.equal(emailVerOk.status, 200);
    assert.ok(phRegJar.header().includes("khama_session="));

    for (const variant of [phLocal, phIntl, phArabicDigits]) {
      const jar = new CookieJar();
      const res = await api(jar, "/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: variant, password: phPass }),
      });
      assert.equal(res.status, 200, `Phone login failed for ${variant}: ${res.text}`);
      assert.ok(
        jar.header().includes("khama_session="),
        `Expected khama_session cookie for ${variant}`
      );
    }

    // Legacy { email, password } still works
    const legacyLoginJar = new CookieJar();
    const legacyLoginRes = await api(legacyLoginJar, "/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: phEmail, password: phPass }),
    });
    assert.equal(legacyLoginRes.status, 200);
    assert.ok(legacyLoginJar.header().includes("khama_session="));

    // Malformed identifier -> 400; wrong password / unknown phone -> identical 401
    const malformedLogin = await api(null, "/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: "not-valid-id", password: phPass }),
    });
    assert.equal(malformedLogin.status, 400);

    const badPassPhone = await api(null, "/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: phLocal, password: "WrongPassword9" }),
    });
    const unknownPhone = await api(null, "/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: "01599998888", password: phPass }),
    });
    assert.equal(badPassPhone.status, 401);
    assert.equal(unknownPhone.status, 401);
    assert.equal(
      (badPassPhone.json as { error?: string }).error,
      (unknownPhone.json as { error?: string }).error
    );

    // 2️⃣5️⃣ Combined Admin+Vendor+Customer test account (`owner@khama.eg`)
    console.log(
      "2️⃣5️⃣ Checking combined Admin + Store + Buyer test account (`owner@khama.eg` / `01088888888`)..."
    );
    const ownerJar = new CookieJar();
    const ownerLoginRes = await api(ownerJar, "/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        identifier: "owner@khama.eg",
        password: "Owner1234",
      }),
    });
    assert.equal(ownerLoginRes.status, 200, `owner@khama.eg login failed: ${ownerLoginRes.text}`);
    assert.ok(ownerJar.header().includes("khama_session="));
    const ownerUser = (
      ownerLoginRes.json as {
        user?: {
          role?: string;
          hasVendorAccess?: boolean;
          vendor?: { slug?: string } | null;
        };
      }
    ).user;
    assert.equal(ownerUser?.role, "ADMIN");
    assert.equal(ownerUser?.hasVendorAccess, true);
    assert.equal(ownerUser?.vendor?.slug, "cairo-street");

    const ownerPhoneJar = new CookieJar();
    const ownerPhoneRes = await api(ownerPhoneJar, "/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        identifier: "01088888888",
        password: "Owner1234",
      }),
    });
    assert.equal(ownerPhoneRes.status, 200, `owner phone login failed: ${ownerPhoneRes.text}`);

    const ownerMe = await api(ownerJar, "/api/auth/me");
    assert.equal(ownerMe.status, 200);
    assert.equal(
      (ownerMe.json as { user?: { hasVendorAccess?: boolean } }).user?.hasVendorAccess,
      true
    );

    // Customer endpoints accessible
    assert.equal((await api(ownerJar, "/api/orders")).status, 200);
    assert.equal((await api(ownerJar, "/api/wishlist")).status, 200);

    // Vendor endpoints accessible for assigned sandbox store (`cairo-street`)
    const ownerVendorDash = await api(ownerJar, "/api/vendor/dashboard");
    assert.equal(ownerVendorDash.status, 200, `owner vendor dash failed: ${ownerVendorDash.text}`);
    assert.equal(
      (ownerVendorDash.json as { vendor?: { slug?: string } }).vendor?.slug,
      "cairo-street"
    );
    assert.equal((await api(ownerJar, "/api/vendor/finance")).status, 200);

    // Admin endpoints accessible
    assert.equal((await api(ownerJar, "/api/admin/dashboard")).status, 200);
    assert.equal((await api(ownerJar, "/api/admin/finance")).status, 200);

    // Regular ADMIN without sandboxVendorSlug remains isolated from vendor endpoints
    assert.equal((await api(adminJar, "/api/vendor/dashboard")).status, 403);
    assert.equal((await api(adminJar, "/api/vendor/finance")).status, 403);

    // 2️⃣6️⃣ Private KYC storage, IDOR/CSP protection, public leakage audit & product publishing gate
    console.log(
      "2️⃣6️⃣ Verifying private KYC files, public projection safety & publishing gate..."
    );

    // Public endpoints must NEVER leak private onboarding/KYC/payout fields
    for (const pubEndpoint of [
      "/api/brands?pageSize=25",
      "/api/brands/cairo-street",
      "/api/products?limit=25",
      "/api/outfits?limit=10",
    ]) {
      const pubRes = await api(null, pubEndpoint);
      assert.equal(pubRes.status, 200);
      for (const secretField of [
        "payoutDestination",
        "payoutAccountName",
        "kycNationalIdFrontUrl",
        "kycCommercialRegUrl",
        "pickupAddress",
        "warehousePhone",
      ]) {
        assert.equal(
          pubRes.text.includes(secretField),
          false,
          `Public endpoint ${pubEndpoint} leaked private field ${secretField}`
        );
      }
    }

    const sampleCat = await prisma.category.findFirstOrThrow({
      select: { id: true },
    });
    const gateProductPayload = {
      title: `Gate Product ${suffix}`,
      categoryId: sampleCat.id,
      gender: "UNISEX",
      description: "Testing onboarding & KYC gate before product publish.",
      basePrice: 650,
      variants: [
        {
          size: "M",
          colorName: "أسود",
          colorHex: "#141414",
          sku: `GATE-${suffix}-M`,
          stockQuantity: 5,
        },
      ],
    };

    // Unverified vendor is blocked from publishing products
    const preKycProd = await api(newVendorJar, "/api/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(gateProductPayload),
    });
    assert.equal(preKycProd.status, 403);
    assert.equal(
      (preKycProd.json as { code?: string }).code,
      "VENDOR_ONBOARDING_INCOMPLETE"
    );

    // Authenticated applicant/customer can upload KYC National ID BEFORE opening/activating a store
    const applicantKycFd = new FormData();
    applicantKycFd.append("docType", "national_id_front");
    applicantKycFd.append(
      "file",
      new Blob([pngBytes], { type: "image/png" }),
      "applicant-id-front.png"
    );
    const applicantKycRes = await api(buyerJar, "/api/vendor/kyc/upload", {
      method: "POST",
      body: applicantKycFd,
    });
    assert.equal(
      applicantKycRes.status,
      201,
      `Pre-store KYC upload by authenticated applicant must succeed: ${applicantKycRes.text}`
    );
    const applicantKycKey = (applicantKycRes.json as { key: string }).key;
    const applicantKycFilePath = path.join(
      process.cwd(),
      "storage",
      "private-kyc",
      applicantKycKey
    );
    createdUploadPaths.push(applicantKycFilePath, `${applicantKycFilePath}.meta.json`);
    assert.equal(
      (await api(buyerJar, `/api/vendor/kyc/file/${applicantKycKey}`)).status,
      200
    );
    assert.equal(
      (await api(adminJar, `/api/vendor/kyc/file/${applicantKycKey}`)).status,
      200
    );
    assert.equal(
      (await api(cairoJar, `/api/vendor/kyc/file/${applicantKycKey}`)).status,
      403
    );

    // KYC upload rejects SVG cleanly and writes valid PNG privately outside public/
    const kycSvgFd = new FormData();
    kycSvgFd.append("docType", "national_id_front");
    kycSvgFd.append(
      "file",
      new Blob(['<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'], {
        type: "image/svg+xml",
      }),
      "id.svg"
    );
    const badKycUp = await api(newVendorJar, "/api/vendor/kyc/upload", {
      method: "POST",
      body: kycSvgFd,
    });
    assert.equal(badKycUp.status, 400);

    const kycPngFd = new FormData();
    kycPngFd.append("docType", "national_id_front");
    kycPngFd.append("file", new Blob([pngBytes], { type: "image/png" }), "id-front.png");
    const goodKycUp = await api(newVendorJar, "/api/vendor/kyc/upload", {
      method: "POST",
      body: kycPngFd,
    });
    assert.equal(goodKycUp.status, 201, `KYC upload failed: ${goodKycUp.text}`);
    const kycKey = (goodKycUp.json as { key: string }).key;
    assert.match(kycKey, /^kyc_[0-9a-f-]{36}\.webp$/i);

    const privateKycFilePath = path.join(
      process.cwd(),
      "storage",
      "private-kyc",
      kycKey
    );
    createdUploadPaths.push(privateKycFilePath, `${privateKycFilePath}.meta.json`);
    const privStat = await fs.stat(privateKycFilePath);
    assert.ok(privStat.size > 0);
    await assert.rejects(
      () => fs.stat(path.join(process.cwd(), "public", "uploads", kycKey)),
      /ENOENT/
    );

    // Private KYC file endpoint blocks guests (401), buyers & other vendors (403), allows owner & Admin (200) + CSP sandbox
    assert.equal((await api(null, `/api/vendor/kyc/file/${kycKey}`)).status, 401);
    assert.equal((await api(buyerJar, `/api/vendor/kyc/file/${kycKey}`)).status, 403);
    assert.equal((await api(cairoJar, `/api/vendor/kyc/file/${kycKey}`)).status, 403);
    assert.equal(
      (await api(adminJar, "/api/vendor/kyc/file/..%2Fpackage.json")).status,
      400
    );

    for (const authorizedJar of [newVendorJar, adminJar]) {
      const fileRes = await fetch(`${BASE}/api/vendor/kyc/file/${kycKey}`, {
        headers: { cookie: authorizedJar.header() },
      });
      assert.equal(fileRes.status, 200);
      assert.equal(fileRes.headers.get("content-security-policy"), "sandbox");
      assert.equal(fileRes.headers.get("x-content-type-options"), "nosniff");
      assert.ok(
        (fileRes.headers.get("cache-control") ?? "").includes("no-store")
      );
      await fileRes.arrayBuffer();
    }

    // Other vendor (cairoJar) cannot attach newVendor's KYC key (IDOR defense)
    const idorOnboarding = await api(cairoJar, "/api/vendor/onboarding", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        logoUrl: "/api/brand-svg?kind=logo&name=CAIRO",
        pickupGovernorate: "Cairo",
        pickupAddress: "14 Kasr El Nil Street, Floor 2, Cairo",
        payoutMethod: "INSTAPAY",
        payoutAccountName: "Omar Khaled",
        payoutDestination: "cairostreet@instapay",
        kycNationalIdFrontUrl: kycKey,
        submitForReview: true,
      }),
    });
    assert.equal(idorOnboarding.status, 403);

    // New vendor submits complete onboarding + KYC
    const submitOnboarding = await api(newVendorJar, "/api/vendor/onboarding", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        logoUrl: `/api/brand-svg?kind=logo&name=ACT${suffix.slice(0, 4)}`,
        pickupGovernorate: "Giza",
        pickupAddress: "18 Dokki Square, 3rd Floor, Giza",
        warehousePhone: "01077665544",
        payoutMethod: "INSTAPAY",
        payoutAccountName: "Owner Test Account",
        payoutDestination: `act_${suffix}@instapay`,
        kycNationalIdFrontUrl: kycKey,
        submitForReview: true,
      }),
    });
    assert.equal(submitOnboarding.status, 200, `Onboarding failed: ${submitOnboarding.text}`);
    assert.equal(
      (submitOnboarding.json as { onboarding: { kycStatus: string } }).onboarding.kycStatus,
      "PENDING_REVIEW"
    );

    // Still blocked while PENDING_REVIEW
    const pendingKycProd = await api(newVendorJar, "/api/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(gateProductPayload),
    });
    assert.equal(pendingKycProd.status, 403);

    // Admin rejects KYC without reason -> 400; rejects with reason -> 200 REJECTED
    const badReject = await api(adminJar, `/api/admin/vendors/${createdVendorId}/kyc`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "REJECT", reason: "" }),
    });
    assert.equal(badReject.status, 400);

    const rejectRes = await api(adminJar, `/api/admin/vendors/${createdVendorId}/kyc`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "REJECT",
        reason: "صورة البطاقة تحتاج وضوحاً أكبر",
      }),
    });
    assert.equal(rejectRes.status, 200);
    assert.equal(
      (rejectRes.json as { vendor: { kycStatus: string } }).vendor.kycStatus,
      "REJECTED"
    );

    // Admin approves KYC -> 200 VERIFIED -> Vendor can now publish products, yet isVerified remains false until explicit verify
    const approveKycRes = await api(
      adminJar,
      `/api/admin/vendors/${createdVendorId}/kyc`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "APPROVE" }),
      }
    );
    assert.equal(approveKycRes.status, 200);
    assert.equal(
      (approveKycRes.json as { vendor: { kycStatus: string; isVerified: boolean } })
        .vendor.kycStatus,
      "VERIFIED"
    );
    assert.equal(
      (approveKycRes.json as { vendor: { kycStatus: string; isVerified: boolean } })
        .vendor.isVerified,
      false,
      "KYC approval must NOT auto-grant the public Verified Store badge"
    );

    const postKycProd = await api(newVendorJar, "/api/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(gateProductPayload),
    });
    assert.equal(postKycProd.status, 201, `Post-KYC publish failed: ${postKycProd.text}`);
    createdProductIds.push(
      (postKycProd.json as { product: { id: string } }).product.id
    );

    // Explicit Admin Verification Toggle enforces ADMIN role & toggles isVerified cleanly
    const buyerVerifyAttempt = await api(
      buyerJar,
      `/api/admin/vendors/${createdVendorId}/verify`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isVerified: true }),
      }
    );
    assert.equal(buyerVerifyAttempt.status, 403);

    const explicitVerifyRes = await api(
      adminJar,
      `/api/admin/vendors/${createdVendorId}/verify`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isVerified: true }),
      }
    );
    assert.equal(explicitVerifyRes.status, 200);
    assert.equal(
      (explicitVerifyRes.json as { vendor: { isVerified: boolean } }).vendor.isVerified,
      true
    );

    const explicitUnverifyRes = await api(
      adminJar,
      `/api/admin/vendors/${createdVendorId}/verify`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isVerified: false }),
      }
    );
    assert.equal(explicitUnverifyRes.status, 200);
    assert.equal(
      (explicitUnverifyRes.json as { vendor: { isVerified: boolean } }).vendor.isVerified,
      false
    );

    // Payout change on a VERIFIED vendor logs VENDOR_PAYOUT_UPDATED in AuditLog
    const payoutAuditBefore = await prisma.auditLog.count({
      where: { targetId: createdVendorId, action: "VENDOR_PAYOUT_UPDATED" },
    });
    const updatePayoutVerified = await api(
      newVendorJar,
      "/api/vendor/onboarding",
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          logoUrl: `/api/brand-svg?kind=logo&name=ACT${suffix.slice(0, 4)}`,
          pickupGovernorate: "Giza",
          pickupAddress: "18 Dokki Square, 3rd Floor, Giza",
          payoutMethod: "BANK_TRANSFER",
          payoutAccountName: "Owner Test Account",
          payoutDestination: "EG380019000500000000263180002",
          payoutBankName: "CIB Egypt",
          submitForReview: true,
        }),
      }
    );
    assert.equal(updatePayoutVerified.status, 200);
    assert.equal(
      (updatePayoutVerified.json as { onboarding: { kycStatus: string } }).onboarding
        .kycStatus,
      "VERIFIED"
    );
    const payoutAuditAfter = await prisma.auditLog.count({
      where: { targetId: createdVendorId, action: "VENDOR_PAYOUT_UPDATED" },
    });
    assert.equal(payoutAuditAfter, payoutAuditBefore + 1);

    console.log(
      "2️⃣7️⃣ Verifying adversarial attack simulations (numeric tampering, price/payment tampering, mass assignment, 10x burst concurrency, IP-spoof brute-force, XSS/URL, fake JPG)..."
    );

    // A) Numeric & Quantity tampering (-1, 0, 0.5, excessive variant/promo bounds, non-finite query)
    for (const badQty of [-1, 0, 0.5, 51]) {
      const quoteBadQty = await api(buyerJar, "/api/cart/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          governorate: "Cairo",
          items: [{ variantId: pSecVariantId, quantity: badQty }],
        }),
      });
      assert.equal(
        quoteBadQty.status,
        400,
        `Expected 400 on /api/cart/quote quantity=${badQty}, got ${quoteBadQty.status}`
      );
    }

    const negCheckout = await api(secCheckoutJar, "/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customerName: "Tamper Buyer",
        customerPhone: secPhone,
        shippingAddress: "القاهرة - مصر الجديدة",
        governorate: "Cairo",
        paymentMethod: "COD",
        paymentScope: "NONE",
        items: [{ variantId: pSecVariantId, quantity: -1 }],
      }),
    });
    assert.equal(negCheckout.status, 400);

    const hugeVariantPatch = await api(
      cairoJar,
      `/api/vendor/variants/${pSecVariantId}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stockQuantity: 9999999, priceOverride: 9999999 }),
      }
    );
    assert.equal(hugeVariantPatch.status, 400);

    const hugePromoRes = await api(adminJar, "/api/admin/promos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: `BIG${suffix.toUpperCase()}`,
        discountType: "FIXED",
        discountValue: 9999999,
        minOrderValue: 0,
      }),
    });
    assert.equal(hugePromoRes.status, 400);

    const infQueryRes = await api(
      null,
      "/api/products?minPrice=Infinity&limit=Infinity"
    );
    assert.equal(infQueryRes.status, 200);

    // B) Client-side price/shipping/discount tampering & fake paymentStatus="PAID" ignored
    const tamperEmail = `tamper-${suffix}@khama.eg`;
    const tamperPhone = `0106${String(crypto.randomInt(1000000, 9999999))}`;
    const tamperJar = new CookieJar();
    const tamperUserId = await registerAndVerifyUser(
      tamperJar,
      {
        name: '<script>alert(1)</script> Tamper User',
        email: tamperEmail,
        phone: tamperPhone,
        password: "TamperPass123",
      },
      "198.51.100.219"
    );
    createdUserIds.push(tamperUserId);

    // C) Mass assignment verification on newly registered user (ignores role: "ADMIN", verified flags)
    const massAssignEmail = `mass-${suffix}@khama.eg`;
    const massAssignPhone = `0116${String(crypto.randomInt(1000000, 9999999))}`;
    const massRes = await api(null, "/api/auth/register", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "198.51.100.220",
      },
      body: JSON.stringify({
        name: "Privilege Test User",
        email: massAssignEmail,
        phone: massAssignPhone,
        password: "SafePass123",
        acceptedTerms: true,
        role: "ADMIN",
        isActive: false,
        emailVerifiedAt: new Date().toISOString(),
        phoneVerifiedAt: new Date().toISOString(),
      }),
    });
    assert.equal(massRes.status, 201);
    const massUser = await prisma.user.findUniqueOrThrow({
      where: { email: massAssignEmail },
      select: {
        id: true,
        role: true,
        isActive: true,
        emailVerifiedAt: true,
        phoneVerifiedAt: true,
      },
    });
    createdUserIds.push(massUser.id);
    assert.equal(massUser.role, "CUSTOMER");
    assert.equal(massUser.isActive, true);
    assert.equal(massUser.emailVerifiedAt, null);
    assert.equal(massUser.phoneVerifiedAt, null);

    await prisma.user.update({
      where: { id: tamperUserId },
      data: { phoneVerifiedAt: new Date() },
    });

    const forgedOrderRes = await api(tamperJar, "/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customerName: '<script>alert("xss")</script> Customer',
        customerPhone: tamperPhone,
        shippingAddress: "الجيزة - المهندسين شارع جامعة الدول",
        governorate: "Cairo",
        paymentMethod: "COD",
        paymentScope: "NONE",
        items: [{ variantId: pSecVariantId, quantity: 1 }],
        // Adversarial extra fields client tries to inject:
        subtotalAmount: 1,
        shippingTotal: 0,
        discountAmount: 9999,
        totalAmount: 1,
        unitPrice: 1,
        paymentStatus: "PAID",
        status: "CONFIRMED",
        paymentVerificationStatus: "APPROVED",
      }),
    });
    assert.equal(
      forgedOrderRes.status,
      201,
      `Expected server-priced checkout 201, got ${forgedOrderRes.status}: ${forgedOrderRes.text}`
    );
    const forgedOrderId = (forgedOrderRes.json as { order: { id: string } }).order.id;
    createdOrderIds.push(forgedOrderId);

    const dbForgedOrder = await prisma.order.findUniqueOrThrow({
      where: { id: forgedOrderId },
      select: {
        subtotalAmount: true,
        discountAmount: true,
        totalAmount: true,
        paymentStatus: true,
        status: true,
        paymentVerificationStatus: true,
        confirmedAt: true,
      },
    });
    assert.equal(dbForgedOrder.subtotalAmount, 500);
    assert.equal(dbForgedOrder.discountAmount, 0);
    assert.ok(dbForgedOrder.totalAmount >= 500);
    assert.equal(dbForgedOrder.paymentStatus, "PENDING");
    assert.equal(dbForgedOrder.status, "PENDING_CONFIRMATION");
    assert.equal(dbForgedOrder.paymentVerificationStatus, "NOT_REQUIRED");
    assert.equal(dbForgedOrder.confirmedAt, null);

    // D) XSS / javascript: URL rejection across SVG, upload, and checkout endpoints
    const xssBrandSvg = await api(
      null,
      "/api/brand-svg?kind=logo&name=%3Cscript%3Ealert(1)%3C/script%3E"
    );
    assert.equal(xssBrandSvg.status, 200);
    assert.equal(xssBrandSvg.text.toLowerCase().includes("<script"), false);
    assert.ok(xssBrandSvg.headers.get("content-security-policy")?.includes("sandbox"));

    const jsUrlCheckout = await api(tamperJar, "/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customerName: "Bad URL User",
        customerPhone: tamperPhone,
        shippingAddress: "القاهرة - مدينة نصر",
        governorate: "Cairo",
        paymentMethod: "INSTAPAY",
        paymentScope: "FULL",
        paymentReceiptUrl: "javascript:alert(1)",
        items: [{ variantId: pSecVariantId, quantity: 1 }],
      }),
    });
    assert.equal(jsUrlCheckout.status, 400);

    // E) Fake .jpg upload containing <script>alert(1)</script> rejected cleanly (400)
    const fakeJpgBytes = Buffer.from("<script>alert(1)</script>fakejpegdata");
    const fakeAssetFd = new FormData();
    fakeAssetFd.append(
      "file",
      new Blob([fakeJpgBytes], { type: "image/jpeg" }),
      "exploit.jpg"
    );
    const fakeAssetUp = await api(cairoJar, "/api/upload", {
      method: "POST",
      body: fakeAssetFd,
    });
    assert.equal(fakeAssetUp.status, 400);

    const fakeKycFd = new FormData();
    fakeKycFd.append("docType", "national_id_front");
    fakeKycFd.append(
      "file",
      new Blob([fakeJpgBytes], { type: "image/jpeg" }),
      "exploit-kyc.jpg"
    );
    const fakeKycUp = await api(newVendorJar, "/api/vendor/kyc/upload", {
      method: "POST",
      body: fakeKycFd,
    });
    assert.equal(fakeKycUp.status, 400);

    // F) IP-spoofing X-Forwarded-For rotation cannot bypass account brute-force limit
    const spoofTarget = `spoof-target-${suffix}@khama.eg`;
    for (let i = 1; i <= 20; i++) {
      await api(null, "/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": `203.0.113.${i}`,
        },
        body: JSON.stringify({ email: spoofTarget, password: "WrongPassword99" }),
      });
    }
    const spoofedBlocked = await api(null, "/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "203.0.113.250",
      },
      body: JSON.stringify({ email: spoofTarget, password: "WrongPassword99" }),
    });
    assert.equal(
      spoofedBlocked.status,
      429,
      "Global per-account lockout must block rotated X-Forwarded-For brute-force"
    );

    // G) 10-parallel concurrency burst tests on PromoCode (maxUses=1) & ProductVariant (stockQuantity=1)
    const burstPromoCode = `BURST10${suffix.toUpperCase()}`;
    const burstPromoCreate = await api(adminJar, "/api/admin/promos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: burstPromoCode,
        discountType: "FIXED",
        discountValue: 50,
        minOrderValue: 100,
        maxUses: 1,
      }),
    });
    assert.equal(burstPromoCreate.status, 201);
    const burstPromoId = (burstPromoCreate.json as { promo: { id: string } }).promo.id;
    createdPromoIds.push(burstPromoId);

    const burstProd = await prisma.product.create({
      data: {
        vendorId: cairoVendor.id,
        categoryId: cat.id,
        title: `Burst Concurrency Product ${suffix}`,
        slug: `burst-conc-${suffix}`,
        description: "Testing 10-request parallel race on promo and stock.",
        basePrice: 600,
        sizeChartJson: "{}",
        isActive: true,
        variants: {
          create: [
            {
              size: ProductSize.M,
              colorName: "أسود",
              colorHex: "#141414",
              sku: `BSTP-${suffix}`,
              stockQuantity: 20,
            },
            {
              size: ProductSize.L,
              colorName: "أبيض",
              colorHex: "#FFFFFF",
              sku: `BSTS-${suffix}`,
              stockQuantity: 1,
            },
          ],
        },
      },
      include: { variants: true },
    });
    createdProductIds.push(burstProd.id);
    const promoBurstVariant = burstProd.variants.find((v) => v.size === ProductSize.M)!;
    const stockBurstVariant = burstProd.variants.find((v) => v.size === ProductSize.L)!;

    const burstPromoPhone = `0127${String(crypto.randomInt(1000000, 9999999))}`;
    const burstPromoJar = new CookieJar();
    const burstPromoUserId = await registerAndVerifyUser(
      burstPromoJar,
      {
        name: "Burst Promo Runner",
        email: `burst-promo-${suffix}@khama.eg`,
        phone: burstPromoPhone,
        password: "BurstUser123",
      },
      "198.51.100.221"
    );
    createdUserIds.push(burstPromoUserId);
    await prisma.user.update({
      where: { id: burstPromoUserId },
      data: { phoneVerifiedAt: new Date() },
    });

    const promoBurstResults = await Promise.all(
      Array.from({ length: 10 }, () =>
        api(burstPromoJar, "/api/checkout", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": "198.51.100.221",
          },
          body: JSON.stringify({
            customerName: "Burst Promo Runner",
            customerPhone: burstPromoPhone,
            shippingAddress: "القاهرة - المعادي",
            governorate: "Cairo",
            paymentMethod: "COD",
            paymentScope: "NONE",
            promoCode: burstPromoCode,
            items: [{ variantId: promoBurstVariant.id, quantity: 1 }],
          }),
        })
      )
    );
    for (const r of promoBurstResults) {
      const oid = (r.json as { order?: { id?: string } } | null)?.order?.id;
      if (r.status === 201 && oid) createdOrderIds.push(oid);
    }
    const promoBurstStatuses = promoBurstResults.map((r) => r.status);
    const promoWins = promoBurstStatuses.filter((s) => s === 201).length;
    const promoConflicts = promoBurstStatuses.filter((s) => s === 409).length;
    assert.equal(
      promoWins,
      1,
      `Expected strictly 1 winner in 10x promo race, got statuses=${JSON.stringify(promoBurstStatuses)}`
    );
    assert.equal(
      promoConflicts,
      9,
      `Expected strictly 9 HTTP 409 rejections in 10x promo race, got statuses=${JSON.stringify(promoBurstStatuses)}`
    );
    const burstPromoAfter = await prisma.promoCode.findUniqueOrThrow({
      where: { id: burstPromoId },
      select: { usedCount: true },
    });
    assert.equal(burstPromoAfter.usedCount, 1);

    const burstStockPhone = `0157${String(crypto.randomInt(1000000, 9999999))}`;
    const burstStockJar = new CookieJar();
    const burstStockUserId = await registerAndVerifyUser(
      burstStockJar,
      {
        name: "Burst Stock Runner",
        email: `burst-stock-${suffix}@khama.eg`,
        phone: burstStockPhone,
        password: "BurstUser123",
      },
      "198.51.100.222"
    );
    createdUserIds.push(burstStockUserId);
    await prisma.user.update({
      where: { id: burstStockUserId },
      data: { phoneVerifiedAt: new Date() },
    });

    const stockBurstResults = await Promise.all(
      Array.from({ length: 10 }, () =>
        api(burstStockJar, "/api/checkout", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": "198.51.100.222",
          },
          body: JSON.stringify({
            customerName: "Burst Stock Runner",
            customerPhone: burstStockPhone,
            shippingAddress: "الجيزة - الدقي",
            governorate: "Giza",
            paymentMethod: "COD",
            paymentScope: "NONE",
            items: [{ variantId: stockBurstVariant.id, quantity: 1 }],
          }),
        })
      )
    );
    for (const r of stockBurstResults) {
      const oid = (r.json as { order?: { id?: string } } | null)?.order?.id;
      if (r.status === 201 && oid) createdOrderIds.push(oid);
    }
    const stockBurstStatuses = stockBurstResults.map((r) => r.status);
    const stockWins = stockBurstStatuses.filter((s) => s === 201).length;
    const stockConflicts = stockBurstStatuses.filter((s) => s === 409).length;
    assert.equal(
      stockWins,
      1,
      `Expected strictly 1 winner in 10x stock race, got statuses=${JSON.stringify(stockBurstStatuses)}`
    );
    assert.equal(
      stockConflicts,
      9,
      `Expected strictly 9 HTTP 409 rejections in 10x stock race, got statuses=${JSON.stringify(stockBurstStatuses)}`
    );
    const burstStockVariantAfter = await prisma.productVariant.findUniqueOrThrow({
      where: { id: stockBurstVariant.id },
      select: { stockQuantity: true },
    });
    assert.equal(burstStockVariantAfter.stockQuantity, 0);

    console.log(
      "2️⃣8️⃣ Verifying customer order cancellation (auth, CSRF, IDOR, stock restore pre-ship, and blocked after SHIPPED)..."
    );
    const cancelPhone = `0108${String(crypto.randomInt(1000000, 9999999))}`;
    const cancelJar = new CookieJar();
    const cancelUserId = await registerAndVerifyUser(
      cancelJar,
      {
        name: "Order Cancel Tester",
        email: `cancel-test-${suffix}@khama.eg`,
        phone: cancelPhone,
        password: "CancelUser123",
      },
      "198.51.100.225"
    );
    createdUserIds.push(cancelUserId);
    await prisma.user.update({
      where: { id: cancelUserId },
      data: { phoneVerifiedAt: new Date() },
    });

    const cancelVarBefore = await prisma.productVariant.findUniqueOrThrow({
      where: { id: promoBurstVariant.id },
      select: { stockQuantity: true },
    });

    const placeCancelableOrder = () =>
      api(cancelJar, "/api/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "198.51.100.225",
        },
        body: JSON.stringify({
          customerName: "Order Cancel Tester",
          customerPhone: cancelPhone,
          shippingAddress: "القاهرة - مصر الجديدة",
          governorate: "Cairo",
          paymentMethod: "COD",
          paymentScope: "NONE",
          items: [{ variantId: promoBurstVariant.id, quantity: 2 }],
        }),
      });

    const ord1Res = await placeCancelableOrder();
    assert.equal(ord1Res.status, 201);
    const ord1Id = (ord1Res.json as { order: { id: string } }).order.id;
    createdOrderIds.push(ord1Id);

    // Unauth & CSRF & IDOR checks
    const unauthCancel = await api(null, `/api/orders/${ord1Id}/cancel`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    assert.equal(unauthCancel.status, 401);

    const evilOriginCancel = await api(cancelJar, `/api/orders/${ord1Id}/cancel`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        origin: "https://evil.example",
      },
      body: "{}",
    });
    assert.equal(evilOriginCancel.status, 403);

    const idorCancel = await api(buyerJar, `/api/orders/${ord1Id}/cancel`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    assert.equal(idorCancel.status, 403);

    // Valid cancellation before SHIPPED restores stock cleanly & records audit log
    const validCancel = await api(cancelJar, `/api/orders/${ord1Id}/cancel`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "تغيير المقاس قبل التجهيز" }),
    });
    assert.equal(validCancel.status, 200, `Expected 200 cancel, got ${validCancel.status}: ${validCancel.text}`);

    const ord1After = await prisma.order.findUniqueOrThrow({
      where: { id: ord1Id },
      include: { vendorOrders: true },
    });
    assert.equal(ord1After.status, "CANCELLED");
    assert.equal(ord1After.vendorOrders[0]?.status, "CANCELLED");
    assert.equal(ord1After.vendorOrders[0]?.cancelledByUserRole, "CUSTOMER");
    assert.equal(ord1After.vendorOrders[0]?.stockRestored, true);

    const varAfterRestore = await prisma.productVariant.findUniqueOrThrow({
      where: { id: promoBurstVariant.id },
      select: { stockQuantity: true },
    });
    assert.equal(varAfterRestore.stockQuantity, cancelVarBefore.stockQuantity);

    const repeatCancel = await api(cancelJar, `/api/orders/${ord1Id}/cancel`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    assert.equal(repeatCancel.status, 400);

    // Order #2 transitions to SHIPPED -> customer cancellation MUST be blocked (400)
    const ord2Res = await placeCancelableOrder();
    assert.equal(ord2Res.status, 201);
    const ord2Id = (ord2Res.json as { order: { id: string } }).order.id;
    createdOrderIds.push(ord2Id);

    const confirmOrd2 = await api(adminJar, `/api/admin/orders/${ord2Id}/confirm`, {
      method: "POST",
    });
    assert.equal(confirmOrd2.status, 200);

    const ord2SubOrder = await prisma.vendorOrder.findFirstOrThrow({
      where: { orderId: ord2Id },
      select: { id: true },
    });

    const shipOrd2 = await api(adminJar, `/api/admin/sub-orders/${ord2SubOrder.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status: "SHIPPED",
        courierName: "BOSTA",
        trackingNumber: `BST-${suffix}`,
      }),
    });
    assert.equal(shipOrd2.status, 200);

    const blockedShippedCancel = await api(
      cancelJar,
      `/api/orders/${ord2Id}/cancel`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "محاولة إلغاء بعد الشحن" }),
      }
    );
    assert.equal(
      blockedShippedCancel.status,
      400,
      "Customer MUST NOT be allowed to cancel an order once it reaches SHIPPED"
    );

    const ord2AfterBlocked = await prisma.order.findUniqueOrThrow({
      where: { id: ord2Id },
      include: { vendorOrders: true },
    });
    assert.equal(ord2AfterBlocked.status, "CONFIRMED");
    assert.equal(ord2AfterBlocked.vendorOrders[0]?.status, "SHIPPED");
    assert.equal(ord2AfterBlocked.vendorOrders[0]?.stockRestored, false);

    console.log("✅ ALL 28 SECURITY HTTP REGRESSION ASSERTIONS PASSED!");
  } finally {
    await prisma.emailOtp.deleteMany({
      where: { createdAt: { gte: testStartedAt } },
    });
    await prisma.phoneOtp.deleteMany({
      where: { createdAt: { gte: testStartedAt } },
    });
    for (const filePath of createdUploadPaths) {
      await fs.unlink(filePath).catch(() => {});
    }
    if (createdOrderIds.length > 0) {
      await prisma.order.deleteMany({
        where: { id: { in: createdOrderIds } },
      });
    }
    if (createdPromoIds.length > 0) {
      await prisma.promoCode.deleteMany({
        where: { id: { in: createdPromoIds } },
      });
    }
    if (createdProductIds.length > 0) {
      await prisma.product.deleteMany({
        where: { id: { in: createdProductIds } },
      });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
    await prisma.auditLog.deleteMany({
      where: { createdAt: { gte: testStartedAt } },
    });
    await prisma.$disconnect();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
