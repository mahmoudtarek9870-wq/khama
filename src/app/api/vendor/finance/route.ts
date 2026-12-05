import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { roundMoney } from "@/lib/constants";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== "VENDOR" || !user.vendor) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
    }

    const vendor = user.vendor;

    const [ledgerEntries, payouts] = await Promise.all([
      prisma.vendorLedgerEntry.findMany({
        where: { vendorId: vendor.id },
        orderBy: { createdAt: "desc" },
        include: {
          vendorOrder: {
            select: {
              id: true,
              courierName: true,
              trackingNumber: true,
              deliveredAt: true,
              order: {
                select: {
                  orderNumber: true,
                  createdAt: true,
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
        where: { vendorId: vendor.id },
        orderBy: { paidAt: "desc" },
        include: {
          _count: { select: { entries: true } },
        },
      }),
    ]);

    const unsettled = ledgerEntries.filter((e) => e.status === "UNSETTLED");
    const unsettledBalance = roundMoney(
      unsettled.reduce((sum, e) => sum + e.netPayable, 0)
    );
    const totalPaidOut = roundMoney(
      payouts.reduce((sum, p) => sum + p.totalAmount, 0)
    );
    const totalGrossDelivered = roundMoney(
      ledgerEntries.reduce((sum, e) => sum + e.grossAmount, 0)
    );
    const totalCommissionPaid = roundMoney(
      ledgerEntries.reduce((sum, e) => sum + e.commissionAmount, 0)
    );

    return NextResponse.json(
      {
        vendor: {
          id: vendor.id,
          storeName: vendor.storeName,
          storeNameEn: vendor.storeNameEn ?? null,
          commissionRate: vendor.commissionRate,
        },
        summary: {
          unsettledBalance,
          totalPaidOut,
          totalGrossDelivered,
          totalCommissionPaid,
          unsettledCount: unsettled.length,
          commissionRate: vendor.commissionRate,
        },
        ledgerEntries,
        payouts,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { error: "تعذر تحميل كشف الحساب المالي" },
      { status: 500 }
    );
  }
}
