import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";

import { canWrite, requireAdmin } from "@/lib/auth";
import { buildAuthUrl, getMetaApp } from "@/lib/instagram";
import { adminBaseUrl } from "@/lib/telegram";

/**
 * «Instagram'ni ulash» tugmasi → Facebook/Instagram login oynasiga yo'naltiradi.
 * Login va parol faqat Meta sahifasida kiritiladi — panelga kelmaydi.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await requireAdmin();
  const base = await adminBaseUrl();
  if (!canWrite(admin)) return NextResponse.redirect(`${base}/instagram?xato=ruxsat`);
  const app = await getMetaApp();
  if (!app) return NextResponse.redirect(`${base}/instagram?xato=sozlanmagan`);

  const state = randomBytes(16).toString("hex");
  const res = NextResponse.redirect(buildAuthUrl(app.appId, `${base}/api/instagram/callback`, state));
  res.cookies.set("ig_oauth_state", state, {
    httpOnly: true,
    secure: base.startsWith("https"),
    sameSite: "lax",
    path: "/api/instagram",
    maxAge: 600,
  });
  return res;
}
