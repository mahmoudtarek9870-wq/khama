import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/http";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { recordAuditLog } from "@/lib/audit";
import {
  ALLOWED_KYC_DOC_TYPES,
  InvalidKycUploadError,
  validateAndPersistPrivateKycFile,
  type KycDocType,
} from "@/lib/kyc-storage";

export async function POST(request: NextRequest) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const auth = await requireAuthenticatedUser(
      "يجب تسجيل الدخول لرفع مستند التوثيق"
    );
    if (!auth.user) return auth.errorResponse;

    if (auth.user.vendor?.status === "SUSPENDED") {
      return NextResponse.json(
        { error: "هذا المتجر موقوف حالياً ولا يمكن رفع مستندات جديدة" },
        { status: 403 }
      );
    }

    const rateLimit = checkRateLimit({
      key: `kyc-upload:${auth.user.id}:${getClientIp(request)}`,
      limit: 25,
      windowMs: 15 * 60 * 1000,
      message: "تم تجاوز الحد المسموح لرفع مستندات التوثيق مؤقتاً",
    });
    if (rateLimit.response) return rateLimit.response;

    const formData = await request.formData();
    const file = formData.get("file");
    const rawDocType = formData.get("docType");

    if (
      typeof rawDocType !== "string" ||
      !ALLOWED_KYC_DOC_TYPES.has(rawDocType as KycDocType)
    ) {
      return NextResponse.json(
        { error: "نوع مستند التوثيق غير صالح" },
        { status: 400 }
      );
    }

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "لم يتم اختيار ملف مستند" },
        { status: 400 }
      );
    }

    const saved = await validateAndPersistPrivateKycFile({
      file,
      docType: rawDocType as KycDocType,
      vendorId: auth.user.vendor?.id ?? null,
      ownerUserId: auth.user.id,
    });

    await recordAuditLog({
      actorId: auth.user.id,
      actorRole: auth.user.role,
      action: "VENDOR_KYC_FILE_UPLOADED",
      targetType: auth.user.vendor ? "Vendor" : "User",
      targetId: auth.user.vendor?.id ?? auth.user.id,
      request,
      metadata: {
        docType: rawDocType,
        kind: saved.kind,
      },
    });

    return NextResponse.json(
      { key: saved.key, docType: rawDocType },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof InvalidKycUploadError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: "حدث خطأ أثناء رفع مستند التوثيق" },
      { status: 500 }
    );
  }
}
