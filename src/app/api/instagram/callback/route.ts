import { NextResponse, type NextRequest } from "next/server";

import { canWrite, requireAdmin } from "@/lib/auth";
import { connectWithCode } from "@/lib/instagram";
import { adminBaseUrl } from "@/lib/telegram";

/** Meta login'dan qaytish: `code` → token saqlanadi → Instagram bo'limiga qaytamiz. */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const admin = await requireAdmin();
  const base = await adminBaseUrl();
  const back = (params: Record<string, string>) => {
    const res = NextResponse.redirect(`${base}/instagram?${new URLSearchParams(params).toString()}`);
    res.cookies.delete({ name: "ig_oauth_state", path: "/api/instagram" });
    return res;
  };

  if (!canWrite(admin)) return back({ xato: "ruxsat" });

  const url = request.nextUrl;
  if (url.searchParams.get("error")) return back({ xato: "bekor" });

  const state = url.searchParams.get("state");
  const code = url.searchParams.get("code");
  const expected = request.cookies.get("ig_oauth_state")?.value;
  if (!code || !state || !expected || state !== expected) return back({ xato: "muddati" });

  const result = await connectWithCode(code, `${base}/api/instagram/callback`);
  return result.ok ? back({ ulandi: "1" }) : back({ xato: "ulanmadi", sabab: result.message.slice(0, 300) });
}
