import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { roundMoney } from "@/lib/constants";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== "ADMIN") {
      return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
    }

    const [vendors, entries, payouts] = await Promise.all([
      prisma.vendor.findMany({
        where: { status: { in: ["APPROVED", "SUSPENDED"] } },
        orderBy: { storeName: "asc" },
        select: {
          id: true,
          storeName: true,
          storeNameEn: true,
          slug: true,
          commissionRate: true,
          status: true,
        },
      }),
      prisma.vendorLedgerEntry.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          vendor: {
            select: { id: true, storeName: true, storeNameEn: true, slug: true },
          },
          vendorOrder: {
            select: {
              id: true,
              courierName: true,
              trackingNumber: true,
              deliveredAt: true,
              actualShippingCost: true,
              codCollectedAmount: true,
              order: {
                select: {
                  orderNumber: true,
                  paymentMethod: true,
                },
              },
            },
          },
          payout: {
            select: {
              id: true,
              payoutMethod: true,
              referenceNumber: true,
              paidAt: true,
            },
          },
        },
      }),
      prisma.vendorPayout.findMany({
        orderBy: { paidAt: "desc" },
        include: {
          vendor: {
            select: { id: true, storeName: true, storeNameEn: true, slug: true },
          },
          _count: { select: { entries: true } },
        },
      }),
    ]);

    const deliveryEntries = entries.filter(
      (e) => e.entryType === "ORDER_DELIVERY"
    );

    const totalGrossSalesDelivered = roundMoney(
      entries.reduce((sum, e) => sum + e.grossAmount, 0)
    );
    const totalPlatformCommission = roundMoney(
      entries.reduce((sum, e) => sum + e.commissionAmount, 0)
    );
    const totalUnsettledDues = roundMoney(
      entries
        .filter((e) => e.status === "UNSETTLED")
        .reduce((sum, e) => sum + e.netPayable, 0)
    );
    const totalSettledPayouts = roundMoney(
      payouts.reduce((sum, p) => sum + p.totalAmount, 0)
    );

    const vendorBalances = vendors.map((v) => {
      const vEntries = entries.filter((e) => e.vendorId === v.id);
      const unsettled = vEntries.filter((e) => e.status === "UNSETTLED");
      const settled = vEntries.filter((e) => e.status === "SETTLED");
      const vDeliveryOrders = deliveryEntries.filter(
        (e) => e.vendorId === v.id && e.status === "UNSETTLED"
      );

      return {
        vendorId: v.id,
        storeName: v.storeName,
        storeNameEn: v.storeNameEn ?? null,
        slug: v.slug,
        commissionRate: v.commissionRate,
        status: v.status,
        unsettledCount: unsettled.length,
        unsettledOrdersCount: vDeliveryOrders.length,
        unsettledGross: roundMoney(
          unsettled.reduce((s, e) => s + e.grossAmount, 0)
        ),
        unsettledCommission: roundMoney(
          unsettled.reduce((s, e) => s + e.commissionAmount, 0)
        ),
        unsettledDeductions: roundMoney(
          unsettled.reduce((s, e) => s + e.deductions, 0)
        ),
        unsettledNet: roundMoney(
          unsettled.reduce((s, e) => s + e.netPayable, 0)
        ),
        settledNet: roundMoney(settled.reduce((s, e) => s + e.netPayable, 0)),
        entriesCount: vEntries.length,
      };
    });

    return NextResponse.json(
      {
        kpis: {
          totalGrossSalesDelivered,
          totalPlatformCommission,
          totalUnsettledDues,
          totalSettledPayouts,
        },
        vendorBalances,
        ledgerEntries: entries,
        payoutHistory: payouts,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { error: "تعذر تحميل بيانات الحسابات والتسويات" },
      { status: 500 }
    );
  }
}
