import { describe, it } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import {
  detectRasterMagicBytes,
  InvalidImageOptimizationError,
  optimizeUploadedImage,
} from "../src/lib/image-optimizer";
import {
  assertSingleSegmentKey,
  resolveStorageConfig,
} from "../src/lib/storage-provider";

describe("Automatic Server-Side WebP Image Optimizer (sharp) & Storage Safety", () => {
  it("converts large PNG/JPEG assets to WebP, resizes per profile, preserves logo alpha, and strips EXIF + polyglots", async () => {
    // 1. Oversized 2400x1800 PNG (product profile -> max 1400x1400)
    const largePng = await sharp({
      create: {
        width: 2400,
        height: 1800,
        channels: 3,
        background: { r: 164, g: 90, b: 69 },
      },
    })
      .png()
      .toBuffer();

    const polyLargePng = Buffer.concat([
      largePng,
      Buffer.from("<script>alert('xss-tail')</script>"),
    ]);

    const productRes = await optimizeUploadedImage({
      buffer: polyLargePng,
      expectedKind: "png",
      profile: "product",
    });

    assert.equal(productRes.extension, "webp");
    assert.equal(productRes.contentType, "image/webp");
    assert.equal(productRes.buffer.subarray(0, 4).toString("ascii"), "RIFF");
    assert.equal(productRes.buffer.subarray(8, 12).toString("ascii"), "WEBP");
    assert.equal(productRes.buffer.includes(Buffer.from("<script")), false);
    assert.equal(productRes.width, 1400);
    assert.equal(productRes.height, 1050);

    // 2. Transparent 1200x1200 logo PNG (logo profile -> max 512x512, keeps alpha)
    const transparentLogoPng = await sharp({
      create: {
        width: 1200,
        height: 1200,
        channels: 4,
        background: { r: 20, g: 20, b: 20, alpha: 0.5 },
      },
    })
      .png()
      .toBuffer();

    const logoRes = await optimizeUploadedImage({
      buffer: transparentLogoPng,
      expectedKind: "png",
      profile: "logo",
    });
    const logoMeta = await sharp(logoRes.buffer).metadata();
    assert.equal(logoMeta.format, "webp");
    assert.equal(logoMeta.hasAlpha, true);
    assert.equal(logoRes.width, 512);
    assert.equal(logoRes.height, 512);

    // 3. Large 2800x2100 JPEG with EXIF Orientation=6 (90 deg CW -> upright portrait) + private EXIF string
    const rawLandscapeJpeg = await sharp({
      create: {
        width: 2800,
        height: 2100,
        channels: 3,
        background: { r: 32, g: 64, b: 96 },
      },
    })
      .withMetadata({
        orientation: 6,
        exif: { IFD0: { Make: "SecretPhoneCameraMeta" } },
      })
      .jpeg({ quality: 90 })
      .toBuffer();

    const kycRes = await optimizeUploadedImage({
      buffer: rawLandscapeJpeg,
      expectedKind: "jpg",
      profile: "kyc",
    });
    const kycMeta = await sharp(kycRes.buffer).metadata();
    assert.equal(kycMeta.format, "webp");
    assert.equal(kycMeta.exif, undefined);
    assert.equal(kycRes.buffer.includes(Buffer.from("SecretPhoneCameraMeta")), false);
    assert.ok(kycRes.width <= 2000 && kycRes.height <= 2000);
    // Oriented 600x400 -> portrait (height > width)
    assert.ok(kycRes.height > kycRes.width);

    // 4. Receipt JPEG (receipt profile -> max 1600x1600)
    const receiptRes = await optimizeUploadedImage({
      buffer: rawLandscapeJpeg,
      expectedKind: "jpg",
      profile: "receipt",
    });
    assert.ok(receiptRes.width <= 1600 && receiptRes.height <= 1600);
  });

  it("rejects fake SVG/HTML payloads, MIME mismatches, pixel bombs, and corrupt rasters cleanly", async () => {
    const svgBuf = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
    );
    assert.equal(detectRasterMagicBytes(svgBuf), null);

    await assert.rejects(
      () =>
        optimizeUploadedImage({
          buffer: svgBuf,
          expectedKind: "png",
          profile: "product",
        }),
      InvalidImageOptimizationError
    );

    const tinyPng = await sharp({
      create: {
        width: 10,
        height: 10,
        channels: 3,
        background: { r: 0, g: 0, b: 0 },
      },
    })
      .png()
      .toBuffer();

    // Magic-byte vs declared MIME mismatch
    await assert.rejects(
      () =>
        optimizeUploadedImage({
          buffer: tinyPng,
          expectedKind: "jpg",
          profile: "product",
        }),
      InvalidImageOptimizationError
    );

    // Absurd PNG header pixel bomb (> 8192px)
    const bombPng = Buffer.from(tinyPng);
    bombPng.writeUInt32BE(24000, 16);
    await assert.rejects(
      () =>
        optimizeUploadedImage({
          buffer: bombPng,
          expectedKind: "png",
          profile: "product",
        }),
      InvalidImageOptimizationError
    );

    // Corrupt JPEG scan bytes after SOI+SOF
    const corruptJpg = Buffer.from([
      0xff, 0xd8, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x10, 0x00, 0x10, 0x01,
      0x01, 0x11, 0x00, 0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f,
      0x00, 0xff, 0xd9,
    ]);
    await assert.rejects(
      () =>
        optimizeUploadedImage({
          buffer: corruptJpg,
          expectedKind: "jpg",
          profile: "product",
        }),
      InvalidImageOptimizationError
    );
  });

  it("enforces safe storage object keys and fails closed when Vercel/Supabase env vars are misconfigured", () => {
    assert.equal(assertSingleSegmentKey("asset-123.webp"), "asset-123.webp");
    assert.throws(() => assertSingleSegmentKey("../secret.webp"));
    assert.throws(() => assertSingleSegmentKey("dir/asset.webp"));
    assert.throws(() => assertSingleSegmentKey("..\\asset.webp"));

    const savedEnv = { ...process.env };
    try {
      process.env.STORAGE_DRIVER = "supabase";
      delete process.env.SUPABASE_URL;
      delete process.env.SUPABASE_SERVICE_ROLE_KEY;
      assert.throws(() => resolveStorageConfig(), /SUPABASE_URL/);

      process.env.STORAGE_DRIVER = "local";
      process.env.VERCEL = "1";
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      assert.throws(() => resolveStorageConfig(), /Vercel production/);

      process.env.STORAGE_DRIVER = "supabase";
      process.env.SUPABASE_URL = "https://example.supabase.co";
      process.env.SUPABASE_SERVICE_ROLE_KEY = "sb-service-role-test-key";
      const cfg = resolveStorageConfig();
      assert.equal(cfg.driver, "supabase");
      assert.equal(cfg.publicBucket, "mersal-public");
      assert.equal(cfg.privateBucket, "mersal-private");
    } finally {
      for (const k of ["STORAGE_DRIVER", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "VERCEL", "NODE_ENV"] as const) {
        const envMap = process.env as Record<string, string | undefined>;
        if (savedEnv[k] === undefined) {
          delete envMap[k];
        } else {
          envMap[k] = savedEnv[k];
        }
      }
    }
  });
});
