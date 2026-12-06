import sharp from "sharp";
import {
  inspectAndSanitizeRasterImage,
  UnsafeImageError,
} from "@/lib/image-security";

export type SupportedRasterInputKind = "jpg" | "png" | "webp";
export type ImageOptimizationProfile = "product" | "logo" | "kyc" | "receipt";

export interface OptimizedWebpResult {
  buffer: Buffer;
  contentType: "image/webp";
  extension: "webp";
  width: number;
  height: number;
  size: number;
}

export class InvalidImageOptimizationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidImageOptimizationError";
  }
}

const PROFILE_CONFIG: Record<
  ImageOptimizationProfile,
  { maxDim: number; quality: number; effort: number; alphaQuality?: number }
> = {
  product: { maxDim: 1400, quality: 80, effort: 4 },
  logo: { maxDim: 512, quality: 85, effort: 4, alphaQuality: 100 },
  kyc: { maxDim: 2000, quality: 85, effort: 4 },
  receipt: { maxDim: 1600, quality: 82, effort: 4 },
};

const MAX_INPUT_PIXELS = 25_000_000;

/**
 * Validates leading/embedded markup prefixes so SVG/HTML polyglots are rejected
 * immediately before any raster decoder inspects the payload.
 */
function hasMarkupSignature(buf: Buffer): boolean {
  const head = buf
    .subarray(0, Math.min(256, buf.length))
    .toString("utf8")
    .trimStart()
    .toLowerCase();
  return (
    head.startsWith("<svg") ||
    head.startsWith("<?xml") ||
    head.startsWith("<!doctype") ||
    head.startsWith("<html") ||
    head.startsWith("<script")
  );
}

/**
 * Extracts only the safe numeric JPEG EXIF orientation tag (1..8) from APP1 TIFF
 * headers before Layer-1 sanitization strips all metadata segments.
 */
function readJpegExifOrientationAngle(buf: Buffer): number {
  try {
    if (buf.length < 16 || buf[0] !== 0xff || buf[1] !== 0xd8) return 0;
    let offset = 2;
    while (offset + 4 <= buf.length) {
      if (buf[offset] !== 0xff) break;
      const marker = buf[offset + 1]!;
      if (marker === 0xda || marker === 0xd9) break;
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        offset += 2;
        continue;
      }
      const segLen = buf.readUInt16BE(offset + 2);
      if (segLen < 2 || offset + 2 + segLen > buf.length) break;

      if (
        marker === 0xe1 &&
        segLen >= 16 &&
        buf.subarray(offset + 4, offset + 10).toString("ascii") === "Exif\0\0"
      ) {
        const tiffStart = offset + 10;
        const endian = buf.subarray(tiffStart, tiffStart + 2).toString("ascii");
        const le = endian === "II";
        if (!le && endian !== "MM") return 0;
        const readU16 = (pos: number) =>
          le ? buf.readUInt16LE(pos) : buf.readUInt16BE(pos);
        const readU32 = (pos: number) =>
          le ? buf.readUInt32LE(pos) : buf.readUInt32BE(pos);

        if (readU16(tiffStart + 2) !== 42) return 0;
        const ifdOffset = readU32(tiffStart + 4);
        const ifdPos = tiffStart + ifdOffset;
        if (ifdPos + 2 > offset + 2 + segLen) return 0;
        const entries = Math.min(readU16(ifdPos), 64);
        for (let i = 0; i < entries; i += 1) {
          const entryPos = ifdPos + 2 + i * 12;
          if (entryPos + 12 > offset + 2 + segLen) break;
          if (readU16(entryPos) === 0x0112) {
            const val = readU16(entryPos + 8);
            if (val === 3) return 180;
            if (val === 6) return 90;
            if (val === 8) return 270;
            return 0;
          }
        }
        return 0;
      }

      offset += 2 + segLen;
    }
  } catch {
    return 0;
  }
  return 0;
}

export function detectRasterMagicBytes(
  buf: Buffer
): SupportedRasterInputKind | null {
  if (buf.length < 12 || hasMarkupSignature(buf)) return null;

  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "jpg";
  }

  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return "png";
  }

  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }

  return null;
}

/**
 * Two-stage secure raster pipeline:
 * 1) Strict structural magic-byte, polyglot & dimension validation BEFORE decoding.
 * 2) Bounded sharp decode, mobile orientation fix, EXIF stripping, resize & WebP compression.
 */
export async function optimizeUploadedImage(params: {
  buffer: Buffer;
  expectedKind: SupportedRasterInputKind;
  profile: ImageOptimizationProfile;
}): Promise<OptimizedWebpResult> {
  const { buffer, expectedKind, profile } = params;
  const detectedKind = detectRasterMagicBytes(buffer);
  if (!detectedKind || detectedKind !== expectedKind) {
    throw new InvalidImageOptimizationError(
      "محتوى الملف لا يطابق صورة صالحة بصيغة JPG أو PNG أو WEBP"
    );
  }

  const orientationAngle =
    detectedKind === "jpg" ? readJpegExifOrientationAngle(buffer) : 0;

  let sanitizedBuffer: Buffer;
  try {
    const sanitized = inspectAndSanitizeRasterImage(
      buffer,
      detectedKind === "jpg" ? "jpeg" : detectedKind
    );
    sanitizedBuffer = sanitized.buffer;
  } catch (err) {
    if (err instanceof UnsafeImageError) {
      throw new InvalidImageOptimizationError(
        "بنية الصورة غير صالحة أو أبعادها تتجاوز الحد المسموح"
      );
    }
    throw new InvalidImageOptimizationError("تعذر التحقق من سلامة الصورة");
  }

  const cfg = PROFILE_CONFIG[profile];
  try {
    let pipeline = sharp(sanitizedBuffer, {
      limitInputPixels: MAX_INPUT_PIXELS,
      failOn: "error",
    }).rotate();

    if (orientationAngle !== 0) {
      pipeline = pipeline.rotate(orientationAngle);
    }

    const { data, info } = await pipeline
      .resize({
        width: cfg.maxDim,
        height: cfg.maxDim,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({
        quality: cfg.quality,
        effort: cfg.effort,
        ...(cfg.alphaQuality !== undefined
          ? { alphaQuality: cfg.alphaQuality }
          : {}),
      })
      .toBuffer({ resolveWithObject: true });

    if (!data || data.length === 0) {
      throw new InvalidImageOptimizationError("تعذر ضغط الصورة المرفوعة");
    }

    return {
      buffer: data,
      contentType: "image/webp",
      extension: "webp",
      width: info.width,
      height: info.height,
      size: data.length,
    };
  } catch (err) {
    if (err instanceof InvalidImageOptimizationError) {
      throw err;
    }
    throw new InvalidImageOptimizationError(
      "تعذر معالجة وضغط الصورة. تأكد أن الملف صورة صالحة وغير تالفة"
    );
  }
}
