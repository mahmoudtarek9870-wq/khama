import { NextRequest } from "next/server";
import { renderGarmentSvg } from "@/lib/garment-svg";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const type = searchParams.get("type") || "tee";
  const color = searchParams.get("color") || "#18181B";
  const brand = searchParams.get("brand") || "KHAMA";
  const badge = searchParams.get("badge") || "EGYPTIAN CRAFT";
  const view = searchParams.get("view") || "front";

  const svg = renderGarmentSvg({ type, color, brand, badge, view });
  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
