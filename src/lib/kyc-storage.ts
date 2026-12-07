import crypto from "node:crypto";
import path from "node:path";
import {
  InvalidImageOptimizationError,
  optimizeUploadedImage,
} from "@/lib/image-optimizer";
import {
  downloadPrivateObject,
  getPrivateLocalRoot,
  readPrivateObjectMetadata,
  uploadPrivateObject,
} from "@/lib/storage-provider";
import { PRIVATE_KYC_KEY_REGEX } from "@/lib/validations";

export type KycDocKind = "jpg" | "png" | "webp" | "pdf";
export type KycStoredKind = "webp" | "pdf";
export type KycDocType =
  | "national_id_front"
  | "national_id_back"
  | "commercial_reg"
  | "tax_card";

export const ALLOWED_KYC_DOC_TYPES: ReadonlySet<KycDocType> = new Set([
  "national_id_front",
  "national_id_back",
  "commercial_reg",
  "tax_card",
]);

export const MAX_KYC_UPLOAD_BYTES = 5 * 1024 * 1024;
export const PRIVATE_KYC_ROOT = getPrivateLocalRoot("kyc");

const MIME_TO_KIND: Record<string, KycDocKind> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

const KIND_TO_MIME: Record<KycDocKind, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  pdf: "application/pdf",
};

export function detectKycMagicBytes(buf: Buffer): KycDocKind | null {
  if (buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "jpg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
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

  // WEBP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }

  // PDF: %PDF- header + %%EOF marker near end
  if (buf.subarray(0, 5).toString("ascii") === "%PDF-") {
    const tail = buf.subarray(Math.max(0, buf.length - 4096)).toString("latin1");
    if (tail.includes("%%EOF")) {
      return "pdf";
    }
  }

  return null;
}

export class InvalidKycUploadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidKycUploadError";
  }
}

export async function validateAndPersistPrivateKycFile(params: {
  file: File;
  docType: KycDocType;
  vendorId?: string | null;
  ownerUserId?: string;
}): Promise<{ key: string; kind: KycStoredKind; contentType: string }> {
  const { file, docType, vendorId = null, ownerUserId = null } = params;
  const declaredMime = (file.type || "").toLowerCase().trim();

  if (declaredMime.includes("svg") || declaredMime.includes("html")) {
    throw new InvalidKycUploadError(
      "هذا النوع من الملفات غير مسموح به. الصيغ المدعومة: JPG, PNG, WEBP, PDF"
    );
  }

  const claimedKind = MIME_TO_KIND[declaredMime];
  if (!claimedKind) {
    throw new InvalidKycUploadError(
      "صيغة المستند غير مدعومة. الصيغ المدعومة: JPG, PNG, WEBP, PDF فقط"
    );
  }

  if (file.size <= 0 || file.size > MAX_KYC_UPLOAD_BYTES) {
    throw new InvalidKycUploadError(
      "حجم المستند يجب أن يكون بين 1 بايت و 5 ميجابايت"
    );
  }

  const rawBuffer: Buffer = Buffer.from(await file.arrayBuffer());
  const detectedKind = detectKycMagicBytes(rawBuffer);
  if (!detectedKind || detectedKind !== claimedKind) {
    throw new InvalidKycUploadError(
      "محتوى الملف لا يطابق صيغة صالحة من JPG أو PNG أو WEBP أو PDF"
    );
  }

  let outputBuffer: Buffer = rawBuffer;
  let storedKind: KycStoredKind = "pdf";
  let contentType = "application/pdf";

  if (detectedKind !== "pdf") {
    try {
      const optimized = await optimizeUploadedImage({
        buffer: rawBuffer,
        expectedKind: detectedKind,
        profile: "kyc",
      });
      outputBuffer = optimized.buffer;
      storedKind = "webp";
      contentType = optimized.contentType;
    } catch (err) {
      if (err instanceof InvalidImageOptimizationError) {
        throw new InvalidKycUploadError(err.message);
      }
      throw new InvalidKycUploadError("تعذر معالجة صورة المستند بأمان");
    }
  }

  const key = `kyc_${crypto.randomUUID()}.${storedKind}`;
  await uploadPrivateObject({
    namespace: "kyc",
    key,
    buffer: outputBuffer,
    contentType,
    metadata: {
      vendorId: vendorId ?? null,
      ownerUserId: ownerUserId ?? null,
      docType,
      originalKind: detectedKind,
      uploadedAt: new Date().toISOString(),
    },
  });

  return { key, kind: storedKind, contentType };
}

export function resolveSafeKycFile(rawKey: string): {
  key: string;
  fullPath: string;
  contentType: string;
} | null {
  const key = rawKey.trim();
  if (!PRIVATE_KYC_KEY_REGEX.test(key)) return null;
  if (path.basename(key) !== key) return null;

  const fullPath = path.resolve(PRIVATE_KYC_ROOT, key);
  if (!fullPath.startsWith(`${PRIVATE_KYC_ROOT}${path.sep}`)) {
    return null;
  }

  const ext = path.extname(key).slice(1).toLowerCase() as KycDocKind;
  const contentType = KIND_TO_MIME[ext];
  if (!contentType) return null;

  return { key, fullPath, contentType };
}

export async function readKycPrivateFile(key: string): Promise<Buffer | null> {
  if (!PRIVATE_KYC_KEY_REGEX.test(key.trim())) return null;
  return downloadPrivateObject({ namespace: "kyc", key: key.trim() });
}

export async function readKycSidecarOwner(keyOrPath: string): Promise<{
  vendorId: string | null;
  ownerUserId: string | null;
} | null> {
  const key = path.basename(keyOrPath.trim());
  if (!PRIVATE_KYC_KEY_REGEX.test(key)) return null;
  const parsed = await readPrivateObjectMetadata<{
    vendorId?: unknown;
    ownerUserId?: unknown;
  }>({
    namespace: "kyc",
    key,
  });
  if (!parsed) return null;
  return {
    vendorId: typeof parsed.vendorId === "string" ? parsed.vendorId : null,
    ownerUserId:
      typeof parsed.ownerUserId === "string" ? parsed.ownerUserId : null,
  };
}

export async function readKycSidecarVendorId(
  keyOrPath: string
): Promise<string | null> {
  const owner = await readKycSidecarOwner(keyOrPath);
  return owner?.vendorId ?? null;
}
