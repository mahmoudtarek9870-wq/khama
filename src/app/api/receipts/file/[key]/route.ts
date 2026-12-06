import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuthenticatedUser } from "@/lib/auth";
import {
  downloadPrivateObject,
  readPrivateObjectMetadata,
} from "@/lib/storage-provider";
import { PRIVATE_RECEIPT_KEY_REGEX } from "@/lib/validations";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  const auth = await requireAuthenticatedUser(
    "يجب تسجيل الدخول لعرض إيصالات التحويل"
  );
  if (!auth.user) return auth.errorResponse;
  const user = auth.user;

  const { key: rawKey } = await context.params;
  const key = rawKey.trim();
  if (!PRIVATE_RECEIPT_KEY_REGEX.test(key) || path.basename(key) !== key) {
    return NextResponse.json(
      { error: "مفتاح إيصال التحويل غير صالح" },
      { status: 400 }
    );
  }

  let authorized = user.role === "ADMIN";
  const receiptApiPath = `/api/receipts/file/${key}`;

  if (!authorized) {
    const [orderMatch, payoutMatch, meta] = await Promise.all([
      prisma.order.findFirst({
        where: {
          customerId: user.id,
          paymentReceiptUrl: receiptApiPath,
        },
        select: { id: true },
      }),
      user.vendor
        ? prisma.vendorPayout.findFirst({
            where: {
              vendorId: user.vendor.id,
              receiptUrl: receiptApiPath,
            },
            select: { id: true },
          })
        : Promise.resolve(null),
      readPrivateObjectMetadata<{ uploadedByUserId?: unknown }>({
        namespace: "receipts",
        key,
      }),
    ]);

    if (
      orderMatch ||
      payoutMatch ||
      (meta && meta.uploadedByUserId === user.id)
    ) {
      authorized = true;
    }
  }

  if (!authorized) {
    return NextResponse.json(
      { error: "غير مصرح بالوصول إلى إيصال التحويل" },
      { status: 403 }
    );
  }

  const fileBuffer = await downloadPrivateObject({
    namespace: "receipts",
    key,
  });
  if (!fileBuffer) {
    return NextResponse.json(
      { error: "إيصال التحويل غير موجود" },
      { status: 404 }
    );
  }

  return new NextResponse(new Uint8Array(fileBuffer), {
    status: 200,
    headers: {
      "Content-Type": "image/webp",
      "Content-Disposition": `inline; filename="${key}"`,
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
    },
  });
}
