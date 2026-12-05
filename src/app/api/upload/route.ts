import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/http";
import {
  inspectAndSanitizeRasterImage,
  UnsafeImageError,
} from "@/lib/image-security";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

type DetectedImageType = "jpg" | "png" | "webp";

const MIME_TO_KIND: Record<string, DetectedImageType> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

function detectImageMagicBytes(buf: Buffer): DetectedImageType | null {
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

  // WEBP: "RIFF" at 0..3 and "WEBP" at 8..11
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }

  return null;
}

export async function POST(request: NextRequest) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const auth = await requireAuthenticatedUser("يجب تسجيل الدخول لرفع الصور");
    if (!auth.user) return auth.errorResponse;
    const user = auth.user;

    const uploadLimit = checkRateLimit({
      key: `upload:${user.id}:${getClientIp(request)}`,
      limit: 30,
      windowMs: 15 * 60 * 1000,
      message: "تم تجاوز الحد المسموح لرفع الصور مؤقتاً",
    });
    if (uploadLimit.response) return uploadLimit.response;

    const formData = await request.formData();
    const file = formData.get("file");
    const purpose = formData.get("purpose");
    const isReceipt = purpose === "receipt";

    // General marketplace asset uploads (products, outfits, brand covers) are restricted to Vendors/Admins
    if (!isReceipt && user.role !== "VENDOR" && user.role !== "ADMIN") {
      return NextResponse.json(
        { error: "رفع صور المنتجات والأطقم متاح لحسابات التجار والإدارة فقط" },
        { status: 403 }
      );
    }

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "لم يتم اختيار ملف صورة" },
        { status: 400 }
      );
    }

    const declaredMime = (file.type || "").toLowerCase().trim();
    if (declaredMime.includes("svg")) {
      return NextResponse.json(
        {
          error:
            "صيغة SVG غير مسموح برفعها. الصيغ المتاحة: JPG, PNG, WEBP فقط",
        },
        { status: 400 }
      );
    }

    const claimedKind = MIME_TO_KIND[declaredMime];
    if (!claimedKind) {
      return NextResponse.json(
        {
          error:
            "صيغة الصورة غير مدعومة. الصيغ المتاحة: JPG, PNG, WEBP فقط",
        },
        { status: 400 }
      );
    }

    if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "حجم الصورة يجب أن يكون بين 1 بايت و 5 ميجابايت" },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const detectedKind = detectImageMagicBytes(buffer);
    if (!detectedKind || detectedKind !== claimedKind) {
      return NextResponse.json(
        {
          error:
            "محتوى الملف لا يطابق صورة صالحة بصيغة JPG أو PNG أو WEBP",
        },
        { status: 400 }
      );
    }

    let sanitizedBuffer: Buffer;
    try {
      const sanitized = inspectAndSanitizeRasterImage(
        buffer,
        detectedKind === "jpg" ? "jpeg" : detectedKind
      );
      sanitizedBuffer = sanitized.buffer;
    } catch (err) {
      const msg =
        err instanceof UnsafeImageError
          ? "بنية الصورة غير صالحة أو أبعادها تتجاوز الحد المسموح"
          : "محتوى الملف لا يطابق صورة صالحة بصيغة JPG أو PNG أو WEBP";
      return NextResponse.json({ error: msg }, { status: 400 });
    }

    const uploadDir = path.join(process.cwd(), "public", "uploads");
    await fs.mkdir(uploadDir, { recursive: true });

    const prefix = isReceipt ? "receipt-" : "asset-";
    const filename = `${prefix}${Date.now()}-${crypto.randomUUID()}.${detectedKind}`;
    await fs.writeFile(path.join(uploadDir, filename), sanitizedBuffer);

    return NextResponse.json({ url: `/uploads/${filename}` }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "حدث خطأ أثناء رفع الصورة" },
      { status: 500 }
    );
  }
}
