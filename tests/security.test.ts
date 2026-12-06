import assert from "node:assert/strict";
import crypto from "node:crypto";
import { after, describe, it } from "node:test";
import { ProductSize } from "@prisma/client";
import { NextRequest } from "next/server";
import {
  DUMMY_PASSWORD_HASH,
  generateOpaqueAuthToken,
  hashEmailOtpCode,
  hashOpaqueToken,
  hashPassword,
  hashPhoneOtpCode,
  signSessionToken,
  signTwoFactorChallenge,
  verifyEmailOtpHash,
  verifyPassword,
  verifyPhoneOtpHash,
  verifySessionToken,
  verifyTwoFactorChallenge,
} from "../src/lib/auth";
import { recordAuditLog, serializeAuditMetadata } from "../src/lib/audit";
import {
  clearDevEmailOutboxForTests,
  escapeEmailHtml,
  getDevEmailOutboxForTests,
  sendEmailVerificationOtp,
  sendPasswordResetEmail,
  sendVendorActivationEmail,
  sendVendorKycStatusEmail,
} from "../src/lib/mailer";
import {
  createPkcePair,
  resolveGoogleUserLogin,
  sanitizeReturnTo,
  signOAuthStateToken,
  verifyOAuthStateToken,
} from "../src/lib/oauth-google";
import {
  isValidEgyptPhone,
  maskEgyptPhone,
  normalizeEgyptPhone,
} from "../src/lib/phone";
import {
  clearDevSmsOutboxForTests,
  getDevSmsOutboxForTests,
  sendPhoneOtpMessage,
} from "../src/lib/sms";
import {
  consumeBackupCode,
  decryptTotpSecret,
  encryptTotpSecret,
  generateBackupCodes,
  generateQrSvgDataUrl,
  generateTotpCode,
  generateTotpSecret,
  verifyTotpCode,
} from "../src/lib/totp";
import {
  CheckoutBusinessError,
  computeCartQuote,
} from "../src/lib/checkout-engine";
import { renderBrandSvg, renderGarmentSvg } from "../src/lib/garment-svg";
import { assertSameOrigin } from "../src/lib/http";
import {
  inspectAndSanitizeRasterImage,
  UnsafeImageError,
} from "../src/lib/image-security";
import { prisma } from "../src/lib/prisma";
import {
  parseAffinityPayload,
  MAX_AFFINITY_HEADER_BYTES,
} from "../src/lib/ranking/VisitorAffinityTracker";
import {
  getClientIp,
  InMemorySlidingWindowStore,
} from "../src/lib/rate-limit";
import {
  detectKycMagicBytes,
  resolveSafeKycFile,
} from "../src/lib/kyc-storage";
import { evaluateVendorPublishingReadiness } from "../src/lib/vendor-onboarding";
import {
  adminVendorKycReviewSchema,
  checkoutSchema,
  createPromoSchema,
  customerCancelOrderSchema,
  emailOtpResendSchema,
  emailOtpVerifySchema,
  isSafeAssetUrl,
  loginSchema,
  normalizePayoutDestination,
  parseLoginIdentifier,
  phoneOtpRequestSchema,
  phoneOtpVerifySchema,
  vendorApplySchema,
  vendorOnboardingSchema,
  vendorSettingsSchema,
  vendorVariantUpdateSchema,
} from "../src/lib/validations";
import { POST as telegramWebhookPost } from "../src/app/api/telegram/webhook/route";

const createdProductIds: string[] = [];
const createdOrderIds: string[] = [];
const createdAuditIds: string[] = [];
const createdUserIds: string[] = [];

after(async () => {
  if (createdAuditIds.length > 0) {
    await prisma.auditLog.deleteMany({
      where: { id: { in: createdAuditIds } },
    });
  }
  if (createdOrderIds.length > 0) {
    await prisma.order.deleteMany({
      where: { id: { in: createdOrderIds } },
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
  await prisma.$disconnect();
});

describe("Security Hardening — Auth, XSS, Validation, Rate Limiting & Atomic Stock", () => {
  it("hashes/verifies passwords with scrypt timingSafeEqual and rejects weak SESSION_SECRET in production", () => {
    const hashed = hashPassword("StrongPass!2026");
    assert.equal(verifyPassword("StrongPass!2026", hashed), true);
    assert.equal(verifyPassword("WrongPass", hashed), false);
    assert.equal(verifyPassword("anything", "malformed-hash"), false);

    // Valid token roundtrip under valid secret
    const prevNodeEnv = process.env.NODE_ENV;
    const prevSecret = process.env.SESSION_SECRET;
    try {
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      process.env.SESSION_SECRET = crypto.randomBytes(32).toString("hex");
      const token = signSessionToken("user-123");
      const decoded = verifySessionToken(token);
      assert.equal(decoded?.userId, "user-123");

      // Tampering invalidates signature
      assert.equal(verifySessionToken(`${token}tampered`), null);

      // Fail-closed when secret is missing or placeholder in production
      process.env.SESSION_SECRET = "khama-dev-session-secret-egyptian-fashion-2026";
      assert.throws(() => signSessionToken("user-123"), /CRITICAL SECURITY ERROR/);
      assert.equal(verifySessionToken(token), null);

      process.env.SESSION_SECRET = "";
      assert.throws(() => signSessionToken("user-123"), /CRITICAL SECURITY ERROR/);
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = prevNodeEnv;
      process.env.SESSION_SECRET = prevSecret;
    }
  });

  it("escapes XML entities (including single quotes) and allowlists SVG colors/kinds against XSS", () => {
    const xssName = '"><script>alert(1)</script>\'onload=alert(2)';
    const brandSvg = renderBrandSvg({
      kind: "logo",
      name: xssName,
      subtitle: "<img src=x onerror=alert(3)>",
      bg: "url(javascript:alert(1))",
      fg: 'red" onclick="alert(1)',
    });
    assert.ok(!brandSvg.toLowerCase().includes("<script"));
    assert.ok(!brandSvg.includes("<img"));
    assert.ok(!brandSvg.includes("javascript:alert"));
    assert.ok(!brandSvg.includes("onclick="));

    const garmentSvg = renderGarmentSvg({
      type: "<script>alert(1)</script>",
      color: "red;alert(1)",
      brand: xssName,
      badge: "'><svg/onload=alert(1)>",
    });
    assert.ok(!garmentSvg.toLowerCase().includes("<script"));
    assert.ok(!garmentSvg.includes("<svg/onload"));
    assert.ok(garmentSvg.includes("&#39;&gt;&lt;svg/onload"));
    assert.ok(garmentSvg.includes("#18181B"));
  });

  it("blocks dangerous URL protocols and invalid quantities/promos via Zod", () => {
    assert.equal(isSafeAssetUrl("/uploads/asset-123.png"), true);
    assert.equal(isSafeAssetUrl("/api/brand-svg?kind=logo&name=X"), true);
    assert.equal(isSafeAssetUrl("https://cdn.mersal.eg/img.webp"), true);

    assert.equal(isSafeAssetUrl("javascript:alert(1)"), false);
    assert.equal(isSafeAssetUrl("data:text/html,<script>alert(1)</script>"), false);
    assert.equal(isSafeAssetUrl("//evil.example/payload.png"), false);
    assert.equal(isSafeAssetUrl("/uploads/../etc/passwd"), false);

    // Checkout schema guards
    const baseOrder = {
      customerName: "سارة المنصور",
      customerPhone: "01012345678",
      shippingAddress: "14 شارع البرازيل، الزمالك",
      governorate: "Cairo",
      paymentMethod: "COD",
      paymentScope: "NONE",
    };

    for (const badQty of [-1, 0, 1.5, 51]) {
      const res = checkoutSchema.safeParse({
        ...baseOrder,
        items: [{ variantId: "v1", quantity: badQty }],
      });
      assert.equal(res.success, false, `Expected qty ${badQty} to fail Zod`);
    }

    // Over 50 line items rejected
    const oversized = checkoutSchema.safeParse({
      ...baseOrder,
      items: Array.from({ length: 51 }, (_, i) => ({
        variantId: `v-${i}`,
        quantity: 1,
      })),
    });
    assert.equal(oversized.success, false);

    // Promo percentage capped at 100 & numeric bounds enforced across promo/variant/settings schemas
    assert.equal(
      createPromoSchema.safeParse({
        code: "BAD200",
        discountType: "PERCENT",
        discountValue: 150,
      }).success,
      false
    );
    assert.equal(
      createPromoSchema.safeParse({
        code: "HUGEFIX",
        discountType: "FIXED",
        discountValue: 9_000_000,
      }).success,
      false
    );
    assert.equal(
      vendorVariantUpdateSchema.safeParse({
        stockQuantity: 9_000_000,
        priceOverride: 500,
      }).success,
      false
    );
    assert.equal(
      vendorVariantUpdateSchema.safeParse({
        stockQuantity: 5,
        priceOverride: 9_000_000,
      }).success,
      false
    );
    assert.equal(
      vendorSettingsSchema.safeParse({
        bio: "Short studio brand bio here",
        returnPolicy: "14 days exchange",
        freeShippingThreshold: 9_000_000,
      }).success,
      false
    );
    assert.equal(customerCancelOrderSchema.safeParse({}).success, true);
    assert.equal(
      customerCancelOrderSchema.safeParse({ reason: "a".repeat(301) }).success,
      false
    );
  });

  it("rejects oversized or malformed visitor affinity headers safely", () => {
    const giant = JSON.stringify({
      preferred_size: "L",
      style_weights: { streetwear: 5 },
      filler: "a".repeat(MAX_AFFINITY_HEADER_BYTES + 100),
    });
    const parsedGiant = parseAffinityPayload(giant);
    assert.equal(parsedGiant.preferred_size, null);
    assert.deepEqual(parsedGiant.style_weights, {});

    const manyKeys: Record<string, number> = {};
    for (let i = 0; i < 60; i++) manyKeys[`style${i}`] = 1;
    const parsedFlood = parseAffinityPayload(
      JSON.stringify({ style_weights: manyKeys })
    );
    assert.deepEqual(parsedFlood.style_weights, {});
  });

  it("extracts client IP safely and enforces sliding-window rate limits", () => {
    const req = new Request("https://mersal.eg/api/auth/login", {
      headers: {
        "x-forwarded-for": "203.0.113.45, 10.0.0.1",
        "x-real-ip": "198.51.100.2",
      },
    });
    assert.equal(getClientIp(req), "203.0.113.45");

    const store = new InMemorySlidingWindowStore();
    const baseMs = 1_700_000_000_000;
    for (let i = 0; i < 3; i++) {
      const dec = store.consume("k1", 3, 60_000, baseMs + i * 1000);
      assert.equal(dec.allowed, true);
    }
    const blocked = store.consume("k1", 3, 60_000, baseMs + 5000);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSeconds >= 50);

    // After sliding window expires
    const recovered = store.consume("k1", 3, 60_000, baseMs + 65_000);
    assert.equal(recovered.allowed, true);
  });

  it("prevents overselling under concurrent atomic stock decrements in SQLite", async () => {
    const cairo = await prisma.vendor.findUnique({
      where: { slug: "cairo-street" },
      select: { id: true },
    });
    const customer = await prisma.user.findUnique({
      where: { email: "customer@khama.eg" },
      select: { id: true },
    });
    const cat = await prisma.category.findFirst({ select: { id: true } });
    assert.ok(cairo && customer && cat);

    const suffix = crypto.randomUUID().slice(0, 6);
    const prod = await prisma.product.create({
      data: {
        vendorId: cairo.id,
        categoryId: cat.id,
        title: `منتج سباق المخزون ${suffix}`,
        slug: `race-test-${suffix}`,
        description: "منتج لاختبار عدم تجاوز المخزون أثناء الطلب المتزامن",
        basePrice: 500,
        sizeChartJson: "{}",
        isActive: true,
        variants: {
          create: [
            {
              size: ProductSize.M,
              colorName: "أسود",
              colorHex: "#141414",
              sku: `RACE-${suffix}`,
              stockQuantity: 1,
            },
          ],
        },
      },
      include: { variants: true },
    });
    createdProductIds.push(prod.id);
    const variantId = prod.variants[0]!.id;

    const attemptAtomicCheckout = async (attemptIdx: number) => {
      return prisma.$transaction(async (tx) => {
        const quote = await computeCartQuote(tx, {
          items: [{ variantId, quantity: 1 }],
          governorate: "Cairo",
          strict: true,
        });
        const updated = await tx.productVariant.updateMany({
          where: { id: variantId, stockQuantity: { gte: 1 } },
          data: { stockQuantity: { decrement: 1 } },
        });
        if (updated.count !== 1) {
          throw new CheckoutBusinessError("Out of stock conflict", 409);
        }
        const order = await tx.order.create({
          data: {
            orderNumber: `RACE-${suffix}-${attemptIdx}`,
            customerId: customer.id,
            customerName: "سارة المنصور",
            customerPhone: "01012345678",
            shippingAddress: "القاهرة",
            governorate: "Cairo",
            subtotalAmount: quote.subtotalAmount,
            shippingTotal: quote.shippingTotal,
            discountAmount: 0,
            totalAmount: quote.totalAmount,
            status: "PENDING_CONFIRMATION",
            paymentMethod: "COD",
            paymentScope: "NONE",
            paidAmount: 0,
            remainingCodAmount: quote.totalAmount,
            paymentVerificationStatus: "NOT_REQUIRED",
            paymentStatus: "PENDING",
          },
        });
        createdOrderIds.push(order.id);
        return order.id;
      });
    };

    const results = await Promise.allSettled([
      attemptAtomicCheckout(1),
      attemptAtomicCheckout(2),
    ]);
    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    assert.equal(fulfilled.length, 1, "Exactly one concurrent checkout should succeed");
    assert.equal(rejected.length, 1, "Second concurrent checkout must fail cleanly");

    const finalVariant = await prisma.productVariant.findUnique({
      where: { id: variantId },
      select: { stockQuantity: true },
    });
    assert.equal(finalVariant?.stockQuantity, 0, "Stock must never drop below 0");
  });

  it("embeds tokenVersion (tv) in signed tokens and runs constant-time dummy password verification", () => {
    const prevSecret = process.env.SESSION_SECRET;
    try {
      process.env.SESSION_SECRET = crypto.randomBytes(32).toString("hex");
      const token = signSessionToken("user-tv", 4);
      const decoded = verifySessionToken(token);
      assert.equal(decoded?.userId, "user-tv");
      assert.equal(decoded?.tv, 4);

      // Legacy or forged token without numeric tv fails verification
      const forgedPayload = Buffer.from(
        JSON.stringify({ userId: "user-tv", exp: Date.now() + 60_000 })
      ).toString("base64url");
      const forgedSig = crypto
        .createHmac("sha256", process.env.SESSION_SECRET)
        .update(forgedPayload)
        .digest("base64url");
      assert.equal(verifySessionToken(`${forgedPayload}.${forgedSig}`), null);

      // Dummy hash must execute real scrypt without throwing and return false
      assert.equal(verifyPassword("random-password", DUMMY_PASSWORD_HASH), false);
    } finally {
      process.env.SESSION_SECRET = prevSecret;
    }
  });

  it("enforces same-origin CSRF checks on mutating requests", () => {
    // Safe GET always allowed
    assert.equal(
      assertSameOrigin(
        new Request("https://mersal.eg/api/products", {
          method: "GET",
          headers: { origin: "https://evil.example", host: "mersal.eg" },
        })
      ),
      null
    );

    // Same-origin POST allowed
    assert.equal(
      assertSameOrigin(
        new Request("https://mersal.eg/api/checkout", {
          method: "POST",
          headers: { origin: "https://mersal.eg", host: "mersal.eg" },
        })
      ),
      null
    );

    // Headerless server/CLI POST allowed unless cross-site Fetch metadata
    assert.equal(
      assertSameOrigin(
        new Request("https://mersal.eg/api/checkout", {
          method: "POST",
          headers: { host: "mersal.eg" },
        })
      ),
      null
    );

    // Mismatched Origin rejected 403
    const badOrigin = assertSameOrigin(
      new Request("https://mersal.eg/api/checkout", {
        method: "POST",
        headers: { origin: "https://evil.example", host: "mersal.eg" },
      })
    );
    assert.equal(badOrigin?.status, 403);

    // Opaque null Origin rejected 403
    const nullOrigin = assertSameOrigin(
      new Request("https://mersal.eg/api/checkout", {
        method: "POST",
        headers: { origin: "null", host: "mersal.eg" },
      })
    );
    assert.equal(nullOrigin?.status, 403);

    // Mismatched Referer rejected 403
    const badReferer = assertSameOrigin(
      new Request("https://mersal.eg/api/checkout", {
        method: "POST",
        headers: { referer: "https://evil.example/form", host: "mersal.eg" },
      })
    );
    assert.equal(badReferer?.status, 403);

    // Cross-site Sec-Fetch-Site rejected 403
    const crossSite = assertSameOrigin(
      new Request("https://mersal.eg/api/checkout", {
        method: "POST",
        headers: { host: "mersal.eg", "sec-fetch-site": "cross-site" },
      })
    );
    assert.equal(crossSite?.status, 403);
  });

  it("validates raster image structures and strips EXIF/text metadata & polyglot tails", () => {
    const makePngChunk = (type: string, data: Buffer) => {
      const lenBuf = Buffer.alloc(4);
      lenBuf.writeUInt32BE(data.length, 0);
      const typeBuf = Buffer.from(type, "ascii");
      const crcBuf = Buffer.alloc(4); // 4-byte placeholder CRC for metadata chunk tests
      return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
    };

    // 1. PNG with tEXt + eXIf chunks and trailing <script> polyglot
    const cleanPng = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "base64"
    );
    const pngBeforeIend = cleanPng.subarray(0, cleanPng.length - 12);
    const pngIend = cleanPng.subarray(cleanPng.length - 12);
    const dirtyPng = Buffer.concat([
      pngBeforeIend,
      makePngChunk("tEXt", Buffer.from("Comment\0<script>alert(1)</script>")),
      makePngChunk("eXIf", Buffer.from("Exif\0\0SecretGPS")),
      pngIend,
      Buffer.from("<script>alert('polyglot')</script>"),
    ]);

    const resPng = inspectAndSanitizeRasterImage(dirtyPng, "png");
    assert.equal(resPng.width, 1);
    assert.equal(resPng.height, 1);
    assert.ok(resPng.strippedBytes > 20);
    assert.equal(resPng.buffer.includes(Buffer.from("<script")), false);
    assert.equal(resPng.buffer.includes(Buffer.from("SecretGPS")), false);
    assert.equal(resPng.buffer.equals(cleanPng), true);

    // 2. Reject spoofed SVG & oversized PNG header dimensions
    assert.throws(
      () =>
        inspectAndSanitizeRasterImage(
          Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'),
          "png"
        ),
      UnsafeImageError
    );

    const absurdPng = Buffer.from(cleanPng);
    absurdPng.writeUInt32BE(25000, 16); // IHDR width = 25000
    assert.throws(
      () => inspectAndSanitizeRasterImage(absurdPng, "png"),
      UnsafeImageError
    );

    // 3. JPEG with APP1 EXIF + byte-stuffed scan + trailing polyglot
    const exifData = Buffer.from("Exif\0\0PrivatePhoneMeta");
    const app1Len = Buffer.alloc(2);
    app1Len.writeUInt16BE(exifData.length + 2, 0);
    const sof0 = Buffer.from([
      0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x10, 0x00, 0x18, 0x01, 0x01, 0x11, 0x00,
    ]);
    const sos = Buffer.from([
      0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0x12, 0xff, 0x00, 0x34,
    ]);
    const dirtyJpg = Buffer.concat([
      Buffer.from([0xff, 0xd8, 0xff, 0xe1]),
      app1Len,
      exifData,
      sof0,
      sos,
      Buffer.from([0xff, 0xd9]),
      Buffer.from("<script>jpg-tail</script>"),
    ]);
    const resJpg = inspectAndSanitizeRasterImage(dirtyJpg, "jpeg");
    assert.equal(resJpg.width, 24);
    assert.equal(resJpg.height, 16);
    assert.equal(resJpg.buffer.includes(Buffer.from("PrivatePhoneMeta")), false);
    assert.equal(resJpg.buffer.includes(Buffer.from("jpg-tail")), false);

    // 4. WEBP with VP8X (EXIF+XMP flags) + EXIF chunk + VP8L + trailing polyglot
    const vp8xPayload = Buffer.alloc(10);
    vp8xPayload[0] = 0x0c; // EXIF (0x08) + XMP (0x04)
    vp8xPayload[4] = 9; // width - 1 => 10
    vp8xPayload[7] = 19; // height - 1 => 20
    const mkWebpChunk = (fourCC: string, payload: Buffer) => {
      const hdr = Buffer.alloc(8);
      hdr.write(fourCC, 0, "ascii");
      hdr.writeUInt32LE(payload.length, 4);
      const pad = payload.length % 2 === 1 ? Buffer.from([0x00]) : Buffer.alloc(0);
      return Buffer.concat([hdr, payload, pad]);
    };
    const vp8lPayload = Buffer.from([0x2f, 0x09, 0xc0, 0x04, 0x00]);
    const webpBody = Buffer.concat([
      mkWebpChunk("VP8X", vp8xPayload),
      mkWebpChunk("EXIF", Buffer.from("EXIF_SECRET_DATA")),
      mkWebpChunk("VP8L", vp8lPayload),
    ]);
    const riffHdr = Buffer.alloc(12);
    riffHdr.write("RIFF", 0, "ascii");
    riffHdr.writeUInt32LE(4 + webpBody.length, 4);
    riffHdr.write("WEBP", 8, "ascii");
    const dirtyWebp = Buffer.concat([
      riffHdr,
      webpBody,
      Buffer.from("<script>webp-tail</script>"),
    ]);
    const resWebp = inspectAndSanitizeRasterImage(dirtyWebp, "webp");
    assert.equal(resWebp.width, 10);
    assert.equal(resWebp.height, 20);
    assert.equal(resWebp.buffer.includes(Buffer.from("EXIF_SECRET_DATA")), false);
    assert.equal(resWebp.buffer.includes(Buffer.from("webp-tail")), false);
    assert.equal(resWebp.buffer[20]! & 0x0c, 0);
  });

  it("fails closed on Telegram webhook in production when secret is missing or invalid", async () => {
    const prevNodeEnv = process.env.NODE_ENV;
    const prevWebhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
    try {
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      delete process.env.TELEGRAM_WEBHOOK_SECRET;

      const noSecretRes = await telegramWebhookPost(
        new NextRequest("https://mersal.eg/api/telegram/webhook", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: { chat: { id: 1 }, text: "/start" } }),
        })
      );
      assert.equal(noSecretRes.status, 503);

      process.env.TELEGRAM_WEBHOOK_SECRET = "unit-test-tg-secret-value";
      const wrongHdrRes = await telegramWebhookPost(
        new NextRequest("https://mersal.eg/api/telegram/webhook", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-telegram-bot-api-secret-token": "wrong-secret",
          },
          body: JSON.stringify({ message: { chat: { id: 1 }, text: "/start" } }),
        })
      );
      assert.equal(wrongHdrRes.status, 401);

      const goodHdrRes = await telegramWebhookPost(
        new NextRequest("https://mersal.eg/api/telegram/webhook", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-telegram-bot-api-secret-token": "unit-test-tg-secret-value",
          },
          body: JSON.stringify({}),
        })
      );
      assert.equal(goodHdrRes.status, 200);
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = prevNodeEnv;
      if (prevWebhookSecret === undefined) {
        delete process.env.TELEGRAM_WEBHOOK_SECRET;
      } else {
        process.env.TELEGRAM_WEBHOOK_SECRET = prevWebhookSecret;
      }
    }
  });

  it("redacts sensitive metadata keys and persists immutable AuditLog rows", async () => {
    const serialized = serializeAuditMetadata({
      orderNumber: "KHM-TEST-1",
      password: "do-not-store",
      telegramLinkToken: "khm_secret",
      nested: { session: "secret-cookie", safeFlag: true },
    });
    assert.ok(serialized);
    assert.equal(serialized.includes("do-not-store"), false);
    assert.equal(serialized.includes("khm_secret"), false);
    assert.equal(serialized.includes("secret-cookie"), false);
    assert.equal(serialized.includes("[REDACTED]"), true);

    const markerAction = `UNIT_TEST_${crypto.randomUUID().slice(0, 6)}`;
    await recordAuditLog({
      actorId: "unit-actor",
      actorRole: "ADMIN",
      action: markerAction,
      targetType: "System",
      targetId: "t-1",
      ipAddress: "127.0.0.1",
      metadata: { password: "leaked", count: 2 },
    });

    const row = await prisma.auditLog.findFirst({
      where: { action: markerAction },
    });
    assert.ok(row);
    createdAuditIds.push(row.id);
    assert.equal(row.actorRole, "ADMIN");
    assert.ok(row.metadataJson?.includes("[REDACTED]"));
    assert.equal(row.metadataJson?.includes("leaked"), false);
  });

  it("encrypts TOTP secrets with AES-256-GCM, verifies TOTP windows, consumes single-use backup codes, and generates local QR SVGs", () => {
    const prevSecret = process.env.SESSION_SECRET;
    try {
      process.env.SESSION_SECRET = crypto.randomBytes(32).toString("hex");
      const rawSecret = generateTotpSecret();
      assert.ok(rawSecret.length >= 32);

      const enc = encryptTotpSecret(rawSecret);
      assert.ok(enc.startsWith("v1:"));
      assert.equal(enc.includes(rawSecret), false);
      assert.equal(decryptTotpSecret(enc), rawSecret);

      // Tampering ciphertext/tag must fail decryption
      const tampered = `${enc.slice(0, -2)}${enc.endsWith("00") ? "ff" : "00"}`;
      assert.throws(() => decryptTotpSecret(tampered));

      // Verify current step & +/- 30s drift window
      const now = 1_765_000_000_000;
      const codeNow = generateTotpCode(rawSecret, now);
      const codePrev = generateTotpCode(rawSecret, now - 30_000);
      const codeOld = generateTotpCode(rawSecret, now - 120_000);
      assert.match(codeNow, /^\d{6}$/);
      assert.equal(verifyTotpCode(rawSecret, codeNow, now), true);
      assert.equal(verifyTotpCode(rawSecret, codePrev, now), true);
      assert.equal(verifyTotpCode(rawSecret, codeOld, now), false);

      // Single-use backup codes
      const { plaintextCodes, hashesJson } = generateBackupCodes(8);
      assert.equal(plaintextCodes.length, 8);
      assert.equal(hashesJson.includes(plaintextCodes[0]!), false);
      const use1 = consumeBackupCode(plaintextCodes[0]!, hashesJson);
      assert.equal(use1.valid, true);
      const replay = consumeBackupCode(plaintextCodes[0]!, use1.remainingJson);
      assert.equal(replay.valid, false);

      // Local QR SVG Data URL without external scripts or URLs
      const qrDataUrl = generateQrSvgDataUrl(
        `otpauth://totp/MERSAL:admin%40khama.eg?secret=${rawSecret}&issuer=MERSAL`
      );
      assert.ok(qrDataUrl.startsWith("data:image/svg+xml;base64,"));
      const decodedSvg = Buffer.from(
        qrDataUrl.replace("data:image/svg+xml;base64,", ""),
        "base64"
      ).toString("utf8");
      assert.ok(decodedSvg.startsWith("<svg"));
      assert.equal(decodedSvg.toLowerCase().includes("<script"), false);
    } finally {
      process.env.SESSION_SECRET = prevSecret;
    }
  });

  it("enforces domain separation between session tokens and 2FA challenge tokens & hashes opaque reset tokens", () => {
    const prevSecret = process.env.SESSION_SECRET;
    try {
      process.env.SESSION_SECRET = crypto.randomBytes(32).toString("hex");
      const sessionTok = signSessionToken("admin-1", 2);
      const challengeTok = signTwoFactorChallenge("admin-1", 2);

      // Session token cannot impersonate a 2FA challenge, and vice versa
      assert.equal(verifySessionToken(challengeTok), null);
      assert.equal(verifyTwoFactorChallenge(sessionTok), null);

      const okChallenge = verifyTwoFactorChallenge(challengeTok);
      assert.equal(okChallenge?.userId, "admin-1");
      assert.equal(okChallenge?.tv, 2);

      const pair = generateOpaqueAuthToken();
      assert.notEqual(pair.rawToken, pair.tokenHash);
      assert.equal(hashOpaqueToken(pair.rawToken), pair.tokenHash);
    } finally {
      process.env.SESSION_SECRET = prevSecret;
    }
  });

  it("escapes user inputs in transactional emails and isolates dev outbox outside production", async () => {
    clearDevEmailOutboxForTests();
    const prevNodeEnv = process.env.NODE_ENV;
    const prevResend = process.env.RESEND_API_KEY;
    try {
      (process.env as Record<string, string | undefined>).NODE_ENV = "test";
      delete process.env.RESEND_API_KEY;

      const xssName = '<script>alert("xss")</script>';
      assert.equal(escapeEmailHtml(xssName).includes("<script>"), false);

      await sendPasswordResetEmail({
        to: "buyer@khama.eg",
        name: xssName,
        resetUrl: "http://127.0.0.1:3000/auth/reset-password?token=abc",
        locale: "en",
      });
      await sendVendorActivationEmail({
        to: "vendor@khama.eg",
        storeName: 'Store "X" <img onerror=alert(1)>',
        ownerName: "Omar",
        activationUrl: "http://127.0.0.1:3000/auth/reset-password?token=def&mode=activate",
        locale: "ar",
      });

      const outbox = getDevEmailOutboxForTests();
      assert.equal(outbox.length, 2);
      assert.equal(outbox[0]!.html.includes("<script>"), false);
      assert.equal(outbox[1]!.html.includes("<img"), false);

      // Outbox must NOT expose emails in production
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      assert.deepEqual(getDevEmailOutboxForTests(), []);
    } finally {
      clearDevEmailOutboxForTests();
      (process.env as Record<string, string | undefined>).NODE_ENV = prevNodeEnv;
      if (prevResend === undefined) {
        delete process.env.RESEND_API_KEY;
      } else {
        process.env.RESEND_API_KEY = prevResend;
      }
    }
  });

  it("normalizes Egyptian mobile numbers across formats & isolates dev SMS outbox", async () => {
    assert.equal(normalizeEgyptPhone("01012345678"), "01012345678");
    assert.equal(normalizeEgyptPhone("+20 111-234-5678"), "01112345678");
    assert.equal(normalizeEgyptPhone("00201212345678"), "01212345678");
    assert.equal(normalizeEgyptPhone("201555556666"), "01555556666");
    assert.equal(normalizeEgyptPhone("٠٠٢٠١٠١٢٣٤٥٦٧٨"), "01012345678");
    assert.equal(normalizeEgyptPhone("1012345678"), "01012345678");

    assert.equal(isValidEgyptPhone("01912345678"), false);
    assert.equal(isValidEgyptPhone("0101234"), false);
    assert.equal(maskEgyptPhone("01012345678"), "010****5678");

    const prevSecret = process.env.SESSION_SECRET;
    const prevNodeEnv = process.env.NODE_ENV;
    try {
      process.env.SESSION_SECRET = crypto.randomBytes(32).toString("hex");
      const hash = hashPhoneOtpCode("01012345678", "482910");
      assert.equal(verifyPhoneOtpHash("01012345678", "482910", hash), true);
      assert.equal(verifyPhoneOtpHash("01012345678", "000000", hash), false);
      assert.equal(verifyPhoneOtpHash("01112345678", "482910", hash), false);

      clearDevSmsOutboxForTests();
      (process.env as Record<string, string | undefined>).NODE_ENV = "test";
      await sendPhoneOtpMessage({
        phone: "01012345678",
        code: "482910",
        purpose: "LOGIN",
        locale: "ar",
      });
      assert.equal(getDevSmsOutboxForTests().length, 1);

      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      assert.deepEqual(getDevSmsOutboxForTests(), []);
    } finally {
      clearDevSmsOutboxForTests();
      (process.env as Record<string, string | undefined>).NODE_ENV = prevNodeEnv;
      process.env.SESSION_SECRET = prevSecret;
    }
  });

  it("blocks open redirects, validates PKCE state tokens, and protects ADMIN accounts during Google OAuth", async () => {
    assert.equal(sanitizeReturnTo("/checkout"), "/checkout");
    assert.equal(sanitizeReturnTo("/orders?tab=1"), "/orders?tab=1");
    assert.equal(sanitizeReturnTo("https://evil.example"), "/");
    assert.equal(sanitizeReturnTo("//evil.example/steal"), "/");
    assert.equal(sanitizeReturnTo("/\\evil.example"), "/");
    assert.equal(sanitizeReturnTo("/safe\r\ninject"), "/");

    const prevSecret = process.env.SESSION_SECRET;
    try {
      process.env.SESSION_SECRET = crypto.randomBytes(32).toString("hex");
      const pkce = createPkcePair();
      assert.ok(pkce.codeVerifier.length >= 32);
      assert.ok(pkce.codeChallenge.length >= 32);

      const stateToken = signOAuthStateToken({
        state: "st-123",
        nonce: "nn-456",
        codeVerifier: pkce.codeVerifier,
        returnTo: "//evil.example",
      });
      const verified = verifyOAuthStateToken(stateToken);
      assert.equal(verified?.state, "st-123");
      assert.equal(verified?.returnTo, "/");
      assert.equal(verifyOAuthStateToken(`${stateToken}x`), null);
    } finally {
      process.env.SESSION_SECRET = prevSecret;
    }

    const suf = crypto.randomUUID().slice(0, 6);
    const gEmail = `oauth-buyer-${suf}@khama.eg`;
    const regRes = await resolveGoogleUserLogin({
      sub: `sub-new-${suf}`,
      email: gEmail,
      emailVerified: true,
      name: "OAuth Buyer",
    });
    assert.equal(regRes.outcome, "SESSION");
    if (regRes.outcome === "SESSION") {
      createdUserIds.push(regRes.user.id);
    }

    const mismatchRes = await resolveGoogleUserLogin({
      sub: `sub-other-${suf}`,
      email: gEmail,
      emailVerified: true,
      name: "Attacker",
    });
    assert.equal(mismatchRes.outcome, "ERROR");
    if (mismatchRes.outcome === "ERROR") {
      assert.equal(mismatchRes.errorCode, "google_account_mismatch");
    }

    // Admin WITHOUT 2FA is refused by Google OAuth
    const adminNo2fa = await resolveGoogleUserLogin({
      sub: `sub-admin-${suf}`,
      email: "admin@khama.eg",
      emailVerified: true,
      name: "Admin",
    });
    assert.equal(adminNo2fa.outcome, "ERROR");
    if (adminNo2fa.outcome === "ERROR") {
      assert.equal(adminNo2fa.errorCode, "admin_password_required");
    }

    // Admin WITH 2FA is routed to TWO_FACTOR_CHALLENGE (never SESSION directly)
    const admin2faEmail = `oauth-adm-${suf}@khama.eg`;
    const adm2fa = await prisma.user.create({
      data: {
        name: "Admin 2FA OAuth",
        email: admin2faEmail,
        phone: "01000009999",
        passwordHash: hashPassword("AdminOAuthPass123"),
        role: "ADMIN",
        twoFactorEnabled: true,
        twoFactorSecretEnc: "v1:stub:stub:stub",
      },
    });
    createdUserIds.push(adm2fa.id);

    const adminWith2fa = await resolveGoogleUserLogin({
      sub: `sub-adm2fa-${suf}`,
      email: admin2faEmail,
      emailVerified: true,
      name: "Admin 2FA OAuth",
    });
    assert.equal(adminWith2fa.outcome, "TWO_FACTOR_CHALLENGE");
  });

  it("parses email OR Egyptian mobile identifiers (including +20 & Arabic digits) and keeps { email, password } compatibility", () => {
    assert.deepEqual(parseLoginIdentifier("  Customer@Khama.EG "), {
      kind: "email",
      value: "customer@khama.eg",
    });
    assert.deepEqual(parseLoginIdentifier("01012345678"), {
      kind: "phone",
      value: "01012345678",
    });
    assert.deepEqual(parseLoginIdentifier("+20 101 234 5678"), {
      kind: "phone",
      value: "01012345678",
    });
    assert.deepEqual(parseLoginIdentifier("٠١٠١٢٣٤٥٦٧٨"), {
      kind: "phone",
      value: "01012345678",
    });
    assert.equal(parseLoginIdentifier("not-a-valid-phone-or-email"), null);

    const legacyEmailRes = loginSchema.safeParse({
      email: "Customer@Khama.eg",
      password: "Password123",
    });
    assert.equal(legacyEmailRes.success, true);
    if (legacyEmailRes.success) {
      assert.equal(legacyEmailRes.data.identifierType, "email");
      assert.equal(legacyEmailRes.data.identifierValue, "customer@khama.eg");
    }

    const phoneIdRes = loginSchema.safeParse({
      identifier: "٠١١٢٣٤٥٦٧٨٩",
      password: "Password123",
    });
    assert.equal(phoneIdRes.success, true);
    if (phoneIdRes.success) {
      assert.equal(phoneIdRes.data.identifierType, "phone");
      assert.equal(phoneIdRes.data.identifierValue, "01123456789");
    }

    const invalidRes = loginSchema.safeParse({
      identifier: "bad-input",
      password: "Password123",
    });
    assert.equal(invalidRes.success, false);
  });

  it("hashes/verifies Email OTPs securely, escapes OTP emails, and restricts Phone OTP schemas to VERIFY_PHONE", async () => {
    const prevSecret = process.env.SESSION_SECRET;
    const prevNodeEnv = process.env.NODE_ENV;
    const prevResend = process.env.RESEND_API_KEY;
    clearDevEmailOutboxForTests();
    try {
      delete process.env.RESEND_API_KEY;
      process.env.SESSION_SECRET = crypto.randomBytes(32).toString("hex");
      const hash = hashEmailOtpCode("Buyer@Khama.EG", "739201");
      assert.equal(verifyEmailOtpHash("buyer@khama.eg", "739201", hash), true);
      assert.equal(verifyEmailOtpHash("buyer@khama.eg", "000000", hash), false);
      assert.equal(verifyEmailOtpHash("other@khama.eg", "739201", hash), false);

      (process.env as Record<string, string | undefined>).NODE_ENV = "test";
      await sendEmailVerificationOtp({
        to: "buyer@khama.eg",
        name: '<img onerror=alert(1)>',
        code: "739201",
        locale: "en",
      });
      const outbox = getDevEmailOutboxForTests();
      assert.equal(outbox.length, 1);
      assert.equal(outbox[0]!.html.includes("<img"), false);
      assert.ok(outbox[0]!.html.includes("739201"));

      assert.equal(
        phoneOtpRequestSchema.safeParse({ phone: "01012345678", purpose: "LOGIN" }).success,
        false
      );
      assert.equal(
        phoneOtpVerifySchema.safeParse({ phone: "01012345678", code: "123456", purpose: "LOGIN" }).success,
        false
      );
      assert.equal(
        phoneOtpRequestSchema.safeParse({ phone: "01012345678", purpose: "VERIFY_PHONE" }).success,
        true
      );
      assert.equal(
        emailOtpVerifySchema.safeParse({ email: "buyer@khama.eg", code: "739201" }).success,
        true
      );
      assert.equal(
        emailOtpResendSchema.safeParse({ email: "buyer@khama.eg" }).success,
        true
      );
    } finally {
      clearDevEmailOutboxForTests();
      (process.env as Record<string, string | undefined>).NODE_ENV = prevNodeEnv;
      process.env.SESSION_SECRET = prevSecret;
      if (prevResend === undefined) {
        delete process.env.RESEND_API_KEY;
      } else {
        process.env.RESEND_API_KEY = prevResend;
      }
    }
  });

  it("validates upgraded vendor application, payout/KYC onboarding schemas, publishing gate & private KYC file safety", async () => {
    assert.equal(
      vendorApplySchema.safeParse({
        storeName: "Cairo Stitch",
        ownerName: "Ali Mahmoud",
        email: "ali@cairo.eg",
        phone: "+20 100 123 4567",
        pickupGovernorate: "Cairo",
        targetAudience: "MEN",
        socialHandle: "@cairostitch",
        bio: "Egyptian heavyweight cotton hoodies & tees crafted in Cairo.",
        returnPolicy: "14 days free exchange with tags.",
        acceptedTerms: false,
      }).success,
      false
    );

    const validApply = vendorApplySchema.safeParse({
      storeName: "Cairo Stitch",
      ownerName: "Ali Mahmoud",
      email: "  ALI@Cairo.EG ",
      phone: "+20 100 123 4567",
      pickupGovernorate: "Giza",
      targetAudience: "WOMEN",
      socialHandle: "@cairostitch",
      bio: "Egyptian heavyweight cotton hoodies & tees crafted in Cairo.",
      returnPolicy: "14 days free exchange with tags.",
      acceptedTerms: true,
    });
    assert.equal(validApply.success, true);
    if (validApply.success) {
      assert.equal(validApply.data.email, "ali@cairo.eg");
      assert.equal(validApply.data.phone, "01001234567");
    }

    assert.equal(
      normalizePayoutDestination("INSTAPAY", "Brand.Pay@InstaPay"),
      "brand.pay@instapay"
    );
    assert.equal(
      normalizePayoutDestination("INSTAPAY", "+20 101 234 5678"),
      "01012345678"
    );
    assert.equal(
      normalizePayoutDestination("MOBILE_WALLET", "01099887766"),
      "01099887766"
    );
    assert.equal(
      normalizePayoutDestination("MOBILE_WALLET", "bad-wallet"),
      null
    );
    assert.equal(
      normalizePayoutDestination(
        "BANK_TRANSFER",
        "eg38 0019 0005 0000 0000 2631 8000 2"
      ),
      "EG380019000500000000263180002"
    );
    assert.equal(normalizePayoutDestination("BANK_TRANSFER", "DE1234"), null);

    assert.equal(
      vendorOnboardingSchema.safeParse({
        logoUrl: "/uploads/logo.png",
        pickupGovernorate: "Cairo",
        pickupAddress: "14 Kasr El Nil Street, Floor 2, Downtown Cairo",
        payoutMethod: "INSTAPAY",
        payoutAccountName: "Ali Mahmoud Hassan",
        payoutDestination: "alimahmoud@instapay",
        kycNationalIdFrontUrl: "../../etc/passwd",
      }).success,
      false
    );

    const kycKey = `kyc_${crypto.randomUUID()}.png`;
    assert.equal(
      vendorOnboardingSchema.safeParse({
        logoUrl: "/uploads/logo.png",
        pickupGovernorate: "Cairo",
        pickupAddress: "14 Kasr El Nil Street, Floor 2, Downtown Cairo",
        payoutMethod: "INSTAPAY",
        payoutAccountName: "Ali Mahmoud Hassan",
        payoutDestination: "alimahmoud@instapay",
        kycNationalIdFrontUrl: kycKey,
      }).success,
      true
    );

    const cleanPng = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "base64"
    );
    assert.equal(detectKycMagicBytes(cleanPng), "png");
    assert.equal(
      detectKycMagicBytes(Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF")),
      "pdf"
    );
    assert.equal(
      detectKycMagicBytes(Buffer.from("<svg><script>alert(1)</script></svg>")),
      null
    );
    assert.equal(resolveSafeKycFile("../secret.pdf"), null);
    assert.equal(resolveSafeKycFile("logo.svg"), null);
    assert.equal(resolveSafeKycFile(kycKey)?.contentType, "image/png");

    assert.equal(
      evaluateVendorPublishingReadiness({
        status: "APPROVED",
        logoUrl: "/uploads/logo.png",
        pickupGovernorate: "Cairo",
        pickupAddress: "14 Kasr El Nil",
        payoutMethod: "INSTAPAY",
        payoutAccountName: "Ali Mahmoud",
        payoutDestination: "ali@instapay",
        kycStatus: "PENDING_REVIEW",
      }).ready,
      false
    );
    assert.equal(
      evaluateVendorPublishingReadiness({
        status: "APPROVED",
        logoUrl: "/uploads/logo.png",
        pickupGovernorate: "Cairo",
        pickupAddress: "14 Kasr El Nil",
        payoutMethod: "INSTAPAY",
        payoutAccountName: "Ali Mahmoud",
        payoutDestination: "ali@instapay",
        kycStatus: "VERIFIED",
      }).ready,
      true
    );

    assert.equal(
      adminVendorKycReviewSchema.safeParse({ action: "REJECT", reason: "" })
        .success,
      false
    );
    assert.equal(
      adminVendorKycReviewSchema.safeParse({
        action: "REJECT",
        reason: "ID photo blurry",
      }).success,
      true
    );

    const prevNodeEnv = process.env.NODE_ENV;
    const prevResend = process.env.RESEND_API_KEY;
    clearDevEmailOutboxForTests();
    try {
      delete process.env.RESEND_API_KEY;
      (process.env as Record<string, string | undefined>).NODE_ENV = "test";
      await sendVendorKycStatusEmail({
        to: "vendor@khama.eg",
        storeName: 'Brand <script>alert(1)</script>',
        ownerName: "Owner",
        decision: "REJECT",
        reason: '<img src=x onerror=alert(1)> Blurry ID',
        portalUrl: "https://mersal.eg/vendor",
        locale: "en",
      });
      const outbox = getDevEmailOutboxForTests();
      assert.equal(outbox.length, 1);
      assert.equal(outbox[0]!.html.includes("<script>"), false);
      assert.equal(outbox[0]!.html.includes("<img"), false);
    } finally {
      clearDevEmailOutboxForTests();
      (process.env as Record<string, string | undefined>).NODE_ENV = prevNodeEnv;
      if (prevResend === undefined) {
        delete process.env.RESEND_API_KEY;
      } else {
        process.env.RESEND_API_KEY = prevResend;
      }
    }
  });
});
