import { connection, NextResponse } from "next/server";
import { getDefaultCommissionRate, isOnlineGatewaysEnabled } from "@/lib/constants";

export async function GET() {
  await connection();
  return NextResponse.json(
    {
      enableOnlineGateways: isOnlineGatewaysEnabled(),
      instapayHandle: process.env.PLATFORM_INSTAPAY_HANDLE?.trim() || "",
      vodafoneCashNumber:
        process.env.PLATFORM_VODAFONE_CASH_NUMBER?.trim() || "",
      defaultCommissionRate: getDefaultCommissionRate(),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
