import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "يرجى تسجيل الدخول لعرض الطلبات" },
        { status: 401 }
      );
    }

    const orders = await prisma.order.findMany({
      where: { customerId: user.id },
      orderBy: { createdAt: "desc" },
      include: {
        vendorOrders: {
          include: {
            vendor: {
              select: {
                id: true,
                storeName: true,
                storeNameEn: true,
                slug: true,
                logoUrl: true,
                returnPolicy: true,
                returnPolicyEn: true,
              },
            },
            items: {
              include: {
                variant: {
                  include: {
                    images: { orderBy: { sortOrder: "asc" }, take: 1 },
                    product: {
                      select: {
                        id: true,
                        title: true,
                        titleEn: true,
                        slug: true,
                        images: { orderBy: { sortOrder: "asc" }, take: 1 },
                        variants: {
                          select: { size: true, colorHex: true, stockQuantity: true },
                        },
                      },
                    },
                  },
                },
                returnRequests: {
                  orderBy: { createdAt: "desc" },
                },
              },
            },
          },
        },
      },
    });

    return NextResponse.json({ orders });
  } catch {
    return NextResponse.json(
      { error: "تعذر تحميل الطلبات" },
      { status: 500 }
    );
  }
}
