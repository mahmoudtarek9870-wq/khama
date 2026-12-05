import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { assertSameOrigin, parseJsonBody } from "@/lib/http";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { createReturnSchema } from "@/lib/validations";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const where =
      user.role === "VENDOR" && user.vendor
        ? { vendorOrder: { vendorId: user.vendor.id } }
        : user.role === "ADMIN"
        ? {}
        : { customerId: user.id };

    const returns = await prisma.returnRequest.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        vendorOrder: {
          select: {
            id: true,
            status: true,
            order: { select: { orderNumber: true } },
            vendor: { select: { id: true, storeName: true, slug: true } },
          },
        },
        orderItem: {
          include: {
            variant: {
              include: {
                product: { select: { id: true, title: true, slug: true } },
              },
            },
          },
        },
      },
    });

    return NextResponse.json({ returns });
  } catch {
    return NextResponse.json(
      { error: "تعذر تحميل طلبات الاستبدال والاسترجاع" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "يرجى تسجيل الدخول لإرسال طلب الاستبدال أو الاسترجاع" },
        { status: 401 }
      );
    }

    const returnLimit = checkRateLimit({
      key: `returns:${user.id}:${getClientIp(request)}`,
      limit: 15,
      windowMs: 15 * 60 * 1000,
      message: "تم تجاوز الحد المسموح لطلبات الاستبدال والاسترجاع مؤقتاً",
    });
    if (returnLimit.response) return returnLimit.response;

    const json = await parseJsonBody(request);
    if (json.errorResponse) return json.errorResponse;
    const parsed = createReturnSchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات الطلب غير مكتملة" },
        { status: 400 }
      );
    }

    const { vendorOrderId, orderItemId, type, requestedSize, reason } =
      parsed.data;

    if (type === "EXCHANGE" && !requestedSize) {
      return NextResponse.json(
        { error: "يرجى اختيار المقاس البديل المطلوب للاستبدال" },
        { status: 400 }
      );
    }

    const orderItem = await prisma.orderItem.findUnique({
      where: { id: orderItemId },
      include: {
        vendorOrder: {
          include: {
            order: true,
          },
        },
        returnRequests: {
          where: { status: { in: ["PENDING", "APPROVED"] } },
        },
      },
    });

    if (!orderItem || orderItem.vendorOrderId !== vendorOrderId) {
      return NextResponse.json(
        { error: "عنصر الطلب غير موجود" },
        { status: 404 }
      );
    }

    if (orderItem.vendorOrder.order.customerId !== user.id) {
      return NextResponse.json(
        { error: "غير مصرح لك بتقديم طلب لهذا العنصر" },
        { status: 403 }
      );
    }

    if (orderItem.vendorOrder.status !== "DELIVERED") {
      return NextResponse.json(
        { error: "يمكن طلب الاستبدال أو الاسترجاع فقط للطلبات التي تم توصيلها" },
        { status: 400 }
      );
    }

    if (orderItem.returnRequests.length > 0) {
      return NextResponse.json(
        { error: "يوجد طلب استبدال أو استرجاع قيد المعالجة لهذا المنتج بالفعل" },
        { status: 409 }
      );
    }

    const returnReq = await prisma.returnRequest.create({
      data: {
        vendorOrderId,
        orderItemId,
        customerId: user.id,
        type,
        requestedSize: type === "EXCHANGE" ? requestedSize ?? null : null,
        reason,
        status: "PENDING",
      },
    });

    return NextResponse.json({ returnRequest: returnReq }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "تعذر إرسال طلب الاستبدال أو الاسترجاع" },
      { status: 500 }
    );
  }
}
