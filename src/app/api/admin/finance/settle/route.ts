import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { adminVendorSettlementSchema } from "@/lib/validations";
import { roundMoney } from "@/lib/constants";

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== "ADMIN") {
      return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
    }

    const body = await request.json();
    const parsed = adminVendorSettlementSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات التسوية غير صالحة" },
        { status: 400 }
      );
    }

    const input = parsed.data;

    const result = await prisma.$transaction(async (tx) => {
      const entries = await tx.vendorLedgerEntry.findMany({
        where: {
          vendorId: input.vendorId,
          status: "UNSETTLED",
          ...(input.entryIds && input.entryIds.length > 0
            ? { id: { in: input.entryIds } }
            : {}),
        },
      });

      if (entries.length === 0) {
        throw new Error("لا توجد مستحقات غير مسوّاة للتاجر المحدد");
      }

      const totalAmount = roundMoney(
        entries.reduce((sum, e) => sum + e.netPayable, 0)
      );

      if (totalAmount <= 0) {
        throw new Error(
          "صافي الرصيد القابل للتحويل يجب أن يكون أكبر من صفر ج.م"
        );
      }

      const payout = await tx.vendorPayout.create({
        data: {
          vendorId: input.vendorId,
          totalAmount,
          payoutMethod: input.payoutMethod,
          referenceNumber: input.referenceNumber?.trim() || null,
          receiptUrl: input.receiptUrl?.trim() || null,
          notes: input.notes?.trim() || null,
          paidAt: new Date(),
        },
      });

      const entryIdsToSettle = entries.map((e) => e.id);
      const updated = await tx.vendorLedgerEntry.updateMany({
        where: {
          id: { in: entryIdsToSettle },
          status: "UNSETTLED",
        },
        data: {
          status: "SETTLED",
          payoutId: payout.id,
        },
      });

      if (updated.count !== entryIdsToSettle.length) {
        throw new Error(
          "حدث تعارض أثناء تسوية المستحقات — يرجى إعادة المحاولة"
        );
      }

      return { payout, settledCount: updated.count };
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "تعذر تنفيذ التسوية المالية";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
