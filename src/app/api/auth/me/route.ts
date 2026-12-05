import { NextResponse } from "next/server";
import {
  getCurrentUser,
  isDemoSwitchEnabled,
  isGoogleOAuthEnabled,
  isRequireAdmin2faEnabled,
} from "@/lib/auth";

export async function GET() {
  const user = await getCurrentUser();
  return NextResponse.json({
    user,
    demoSwitchEnabled: isDemoSwitchEnabled(),
    googleOAuthEnabled: isGoogleOAuthEnabled(),
    requireAdmin2fa: isRequireAdmin2faEnabled(),
  });
}
