"use server";

import { createHash } from "node:crypto";
import { after } from "next/server";
import { headers } from "next/headers";

import { notifyPartnerBot } from "@/lib/partner-bot";
import { createAdminClient } from "@/lib/supabase/admin";

export type ApplyState = {
  status: "idle" | "success" | "error";
  message: string;
  field?: string;
};

const ERRORS: Record<string, { field?: string; message: string }> = {
  partner: { message: "Bu havola endi faol emas." },
  full_name: { field: "full_name", message: "Ism va familiyangizni toʻliq kiriting." },
  phone: { field: "phone", message: "Telefon raqam notoʻgʻri. Masalan: 90 123 45 67" },
  telegram: { field: "telegram", message: "Telegram username (@ bilan) yoki Telegram ochiq telefon raqamni kiriting." },
  gender: { field: "gender", message: "Jinsingizni tanlang." },
  age_range: { field: "age_range", message: "Yosh oraligʻingizni tanlang." },
  duplicate: { message: "Bu raqamdan ariza yaqinda yuborilgan. Tez orada siz bilan bogʻlanamiz." },
};

/** Hamkor havolasidagi ariza: bazaga yoziladi va hamkor botiga xabar ketadi. */
export async function submitPartnerApplication(_prev: ApplyState, fd: FormData): Promise<ApplyState> {
  const get = (key: string) => String(fd.get(key) ?? "").trim();
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || h.get("x-real-ip") || "";
  const ipHash = ip
    ? createHash("sha256").update(`${ip}:${process.env.SUPABASE_SERVICE_ROLE_KEY ?? "yw"}`).digest("hex").slice(0, 32)
    : null;

  const { data, error } = await createAdminClient().rpc("submit_partner_application", {
    p_slug: get("slug"),
    p_full_name: get("full_name"),
    p_phone: get("phone"),
    p_telegram: get("telegram"),
    p_gender: get("gender"),
    p_age_range: get("age_range"),
    p_promo_code: get("promo_code") || undefined,
    p_ip_hash: ipHash ?? undefined,
    p_user_agent: (h.get("user-agent") ?? "").slice(0, 400) || undefined,
  });

  if (error) return { status: "error", message: "Arizani yuborib boʻlmadi. Birozdan soʻng qayta urinib koʻring." };

  const result = data as unknown as { ok: boolean; id?: string; error?: string };
  if (!result?.ok) {
    const known = ERRORS[result?.error ?? ""];
    return { status: "error", message: known?.message ?? "Maʼlumotlarni tekshirib qayta yuboring.", field: known?.field };
  }

  // Bot xabari javobni kechiktirmasin.
  if (result.id) {
    const id = result.id;
    after(() => notifyPartnerBot(id).catch((e) => console.error("[hamkor] bot xabari", e)));
  }

  return { status: "success", message: "Arizangiz qabul qilindi!" };
}
