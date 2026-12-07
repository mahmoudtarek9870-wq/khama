import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/auth";
import { roundMoney } from "@/lib/constants";

export async function GET() {
  try {
    const auth = await requireAdminSession();
    if (!auth.user) return auth.errorResponse;

    const [
      vendors,
      activeInStockProducts,
      vendorOrders,
      totalOrdersCount,
      promoCodes,
      categories,
    ] =
      await Promise.all([
        prisma.vendor.findMany({
          orderBy: { createdAt: "desc" },
          include: {
            user: {
              select: {
                name: true,
                email: true,
                phone: true,
                mustSetPassword: true,
              },
            },
            _count: { select: { products: true, vendorOrders: true } },
          },
        }),
        prisma.product.groupBy({
          by: ["vendorId"],
          where: {
            isActive: true,
            variants: { some: { stockQuantity: { gt: 0 } } },
          },
          _count: { _all: true },
        }),
        prisma.vendorOrder.findMany({
          where: { status: { not: "CANCELLED" } },
          select: {
            vendorId: true,
            subtotal: true,
            shippingFee: true,
            commissionAmount: true,
            netPayout: true,
            status: true,
          },
        }),
        prisma.order.count(),
        prisma.promoCode.findMany({
          orderBy: { code: "asc" },
          include: {
            vendor: {
              select: {
                id: true,
                storeName: true,
                storeNameEn: true,
                slug: true,
              },
            },
          },
        }),
        prisma.category.findMany({
          orderBy: [{ parentId: "asc" }, { name: "asc" }],
          include: {
            parent: { select: { id: true, name: true, nameEn: true } },
            _count: { select: { products: true } },
          },
        }),
      ]);

    const gmv = roundMoney(
      vendorOrders.reduce((sum, vo) => sum + vo.subtotal, 0)
    );
    const totalCommission = roundMoney(
      vendorOrders.reduce((sum, vo) => sum + vo.commissionAmount, 0)
    );
    const activeBrandsCount = vendors.filter(
      (v) => v.status === "APPROVED"
    ).length;

    const payouts = vendors.map((v) => {
      const ordersForVendor = vendorOrders.filter((vo) => vo.vendorId === v.id);
      const grossSales = roundMoney(
        ordersForVendor.reduce((s, o) => s + o.subtotal, 0)
      );
      const commissionDeducted = roundMoney(
        ordersForVendor.reduce((s, o) => s + o.commissionAmount, 0)
      );
      const netPayoutDue = roundMoney(
        ordersForVendor.reduce((s, o) => s + o.netPayout, 0)
      );

      return {
        vendorId: v.id,
        storeName: v.storeName,
        storeNameEn: v.storeNameEn ?? null,
        slug: v.slug,
        status: v.status,
        commissionRate: v.commissionRate,
        telegramChatId: v.telegramChatId,
        telegramNotificationsEnabled: v.telegramNotificationsEnabled,
        ordersCount: ordersForVendor.length,
        grossSales,
        commissionDeducted,
        netPayoutDue,
      };
    });

    const activeCountByVendorId = new Map(
      activeInStockProducts.map((row) => [row.vendorId, row._count._all])
    );

    const vendorsWithStats = vendors.map((v) => ({
      ...v,
      activeProductsCount: activeCountByVendorId.get(v.id) ?? 0,
    }));

    return NextResponse.json({
      kpis: {
        gmv,
        totalCommission,
        activeBrandsCount,
        totalOrdersCount,
      },
      vendors: vendorsWithStats,
      payouts,
      promoCodes,
      categories,
    });
  } catch {
    return NextResponse.json(
      { error: "تعذر تحميل بيانات لوحة الإدارة" },
      { status: 500 }
    );
  }
}
