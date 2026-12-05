import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/auth";
import { assertSameOrigin, parseJsonBody, SafeDomainError } from "@/lib/http";
import { adminVendorSettlementSchema } from "@/lib/validations";
import { roundMoney } from "@/lib/constants";
import { recordAuditLog } from "@/lib/audit";

export async function POST(request: NextRequest) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const auth = await requireAdminSession();
    if (!auth.user) return auth.errorResponse;

    const json = await parseJsonBody(request);
    if (json.errorResponse) return json.errorResponse;
    const parsed = adminVendorSettlementSchema.safeParse(json.body);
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
        throw new SafeDomainError("لا توجد مستحقات غير مسوّاة للتاجر المحدد", 400);
      }

      const totalAmount = roundMoney(
        entries.reduce((sum, e) => sum + e.netPayable, 0)
      );

      if (totalAmount <= 0) {
        throw new SafeDomainError(
          "صافي الرصيد القابل للتحويل يجب أن يكون أكبر من صفر ج.م",
          400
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
        throw new SafeDomainError(
          "حدث تعارض أثناء تسوية المستحقات — يرجى إعادة المحاولة",
          409
        );
      }

      return { payout, settledCount: updated.count };
    });

    await recordAuditLog({
      actorId: auth.user.id,
      actorRole: auth.user.role,
      action: "ADMIN_FINANCE_SETTLE",
      targetType: "VendorPayout",
      targetId: result.payout.id,
      request,
      metadata: {
        vendorId: input.vendorId,
        totalAmount: result.payout.totalAmount,
        settledCount: result.settledCount,
        payoutMethod: input.payoutMethod,
      },
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof SafeDomainError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "تعذر تنفيذ التسوية المالية" },
      { status: 500 }
    );
  }
}
