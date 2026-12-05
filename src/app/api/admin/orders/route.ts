import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== "ADMIN") {
      return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
    }

    const filterStatus = request.nextUrl.searchParams.get("status");

    const orders = await prisma.order.findMany({
      where:
        filterStatus &&
        ["PENDING_CONFIRMATION", "CONFIRMED", "COMPLETED", "CANCELLED"].includes(
          filterStatus
        )
          ? {
              status: filterStatus as
                | "PENDING_CONFIRMATION"
                | "CONFIRMED"
                | "COMPLETED"
                | "CANCELLED",
            }
          : undefined,
      orderBy: { createdAt: "desc" },
      include: {
        vendorOrders: {
          orderBy: { vendor: { storeName: "asc" } },
          include: {
            vendor: {
              select: {
                id: true,
                storeName: true,
                storeNameEn: true,
                slug: true,
                telegramChatId: true,
                telegramNotificationsEnabled: true,
                commissionRate: true,
              },
            },
            items: {
              include: {
                variant: {
                  include: {
                    product: {
                      select: {
                        id: true,
                        title: true,
                        titleEn: true,
                        slug: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    const [
      pendingConfirmationCount,
      pendingReviewCount,
      confirmedCount,
      completedCount,
    ] = await Promise.all([
      prisma.order.count({ where: { status: "PENDING_CONFIRMATION" } }),
      prisma.order.count({
        where: { paymentVerificationStatus: "PENDING_REVIEW" },
      }),
      prisma.order.count({ where: { status: "CONFIRMED" } }),
      prisma.order.count({ where: { status: "COMPLETED" } }),
    ]);

    return NextResponse.json(
      {
        orders,
        counts: {
          pendingConfirmationCount,
          pendingReviewCount,
          confirmedCount,
          completedCount,
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { error: "تعذر تحميل طلبات الإدارة" },
      { status: 500 }
    );
  }
}
