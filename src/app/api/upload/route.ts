import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/http";
import {
  detectRasterMagicBytes,
  InvalidImageOptimizationError,
  optimizeUploadedImage,
  type ImageOptimizationProfile,
  type SupportedRasterInputKind,
} from "@/lib/image-optimizer";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  uploadPrivateObject,
  uploadPublicAsset,
} from "@/lib/storage-provider";

const MIME_TO_KIND: Record<string, SupportedRasterInputKind> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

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
    const purposeRaw = formData.get("purpose");
    const purpose = typeof purposeRaw === "string" ? purposeRaw.trim() : "asset";
    const isReceipt = purpose === "receipt";
    const isLogo = purpose === "logo";

    // General marketplace asset uploads (products, outfits, store logos) are restricted to Vendors/Admins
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

    const rawBuffer = Buffer.from(await file.arrayBuffer());
    const detectedKind = detectRasterMagicBytes(rawBuffer);
    if (!detectedKind || detectedKind !== claimedKind) {
      return NextResponse.json(
        {
          error:
            "محتوى الملف لا يطابق صورة صالحة بصيغة JPG أو PNG أو WEBP",
        },
        { status: 400 }
      );
    }

    const profile: ImageOptimizationProfile = isReceipt
      ? "receipt"
      : isLogo
      ? "logo"
      : "product";

    let optimized;
    try {
      optimized = await optimizeUploadedImage({
        buffer: rawBuffer,
        expectedKind: detectedKind,
        profile,
      });
    } catch (err) {
      const msg =
        err instanceof InvalidImageOptimizationError
          ? err.message
          : "محتوى الملف لا يطابق صورة صالحة بصيغة JPG أو PNG أو WEBP";
      return NextResponse.json({ error: msg }, { status: 400 });
    }

    if (isReceipt) {
      const receiptKey = `rcpt_${crypto.randomUUID()}.${optimized.extension}`;
      await uploadPrivateObject({
        namespace: "receipts",
        key: receiptKey,
        buffer: optimized.buffer,
        contentType: optimized.contentType,
        metadata: {
          uploadedByUserId: user.id,
          role: user.role,
          uploadedAt: new Date().toISOString(),
        },
      });
      return NextResponse.json(
        {
          url: `/api/receipts/file/${receiptKey}`,
          key: receiptKey,
          contentType: optimized.contentType,
        },
        { status: 201 }
      );
    }

    const prefix = isLogo ? "logo-" : "asset-";
    const objectKey = `${prefix}${Date.now()}-${crypto.randomUUID()}.${optimized.extension}`;
    const uploaded = await uploadPublicAsset({
      objectKey,
      buffer: optimized.buffer,
      contentType: optimized.contentType,
      cacheControl: "31536000",
    });

    return NextResponse.json(
      {
        url: uploaded.url,
        key: uploaded.key,
        contentType: optimized.contentType,
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "حدث خطأ أثناء رفع الصورة" },
      { status: 500 }
    );
  }
}
