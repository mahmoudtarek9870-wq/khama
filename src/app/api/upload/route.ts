import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";

const ALLOWED_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/svg+xml": "svg",
};

const RECEIPT_ALLOWED_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "يجب تسجيل الدخول لرفع الصور" },
        { status: 401 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");
    const purpose = formData.get("purpose");
    const isReceipt = purpose === "receipt";

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "لم يتم اختيار ملف صورة" },
        { status: 400 }
      );
    }

    const allowedMap = isReceipt ? RECEIPT_ALLOWED_EXT : ALLOWED_EXT;
    const ext = allowedMap[file.type];
    if (!ext) {
      return NextResponse.json(
        {
          error: isReceipt
            ? "صيغة إيصال التحويل غير مدعومة. الصيغ المتاحة: JPG, JPEG, PNG, WEBP"
            : "صيغة الملف غير مدعومة. الصيغ المتاحة: JPG, PNG, WEBP, SVG",
        },
        { status: 400 }
      );
    }

    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json(
        { error: "حجم الصورة يجب ألا يتجاوز 5 ميجابايت" },
        { status: 400 }
      );
    }

    const uploadDir = path.join(process.cwd(), "public", "uploads");
    await fs.mkdir(uploadDir, { recursive: true });

    const prefix = isReceipt ? "receipt-" : "";
    const filename = `${prefix}${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
    const bytes = await file.arrayBuffer();
    await fs.writeFile(path.join(uploadDir, filename), Buffer.from(bytes));

    return NextResponse.json({ url: `/uploads/${filename}` }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "حدث خطأ أثناء رفع الصورة" },
      { status: 500 }
    );
  }
}
