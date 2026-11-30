"use server";

import { revalidatePath } from "next/cache";

import type { HamkorResult } from "../types";
import { canWrite, requireAdmin } from "@/lib/auth";
import { PARTNER_SLUG_RE, partnerSlugFromName, partnerUrlLabel } from "@/lib/partner-link";
import { createAdminClient } from "@/lib/supabase/admin";
import { slugify } from "@/lib/constants";

async function guard() {
  const admin = await requireAdmin();
  if (!canWrite(admin)) throw new Error("forbidden");
  return admin;
}

function refresh() {
  revalidatePath("/hamkorlar", "layout");
}

/** Hamkor qo'shish: F.I.Sh → avtomatik havola (yoshlarwiki.uz/hamkor/<ism>). */
export async function createPartner(_prev: HamkorResult, fd: FormData): Promise<HamkorResult> {
  const admin = await requireAdmin();
  if (!canWrite(admin)) return { status: "error", message: "Sizda ruxsat yoʻq." };

  const fullName = String(fd.get("full_name") ?? "").trim().replace(/\s+/g, " ");
  const wanted = slugify(String(fd.get("slug") ?? "")) || partnerSlugFromName(fullName);

  if (fullName.length < 3) return { status: "error", message: "Hamkorning F.I.Sh ni kiriting." };
  if (!wanted || !PARTNER_SLUG_RE.test(wanted)) {
    return { status: "error", message: "Havola uchun ism lotin harflarida boʻlishi kerak (masalan: sanjar)." };
  }

  // Band bo'lsa: sanjar → sanjar-2 → sanjar-3 …
  const db = createAdminClient();
  const { data: taken } = await db.from("partners").select("slug").like("slug", `${wanted}%`);
  const used = new Set((taken ?? []).map((r) => r.slug));
  let slug = wanted;
  for (let n = 2; used.has(slug); n += 1) slug = `${wanted}-${n}`;

  const { error } = await db.from("partners").insert({ full_name: fullName, slug, created_by: admin.id });
  if (error) {
    return {
      status: "error",
      message: error.code === "23505" ? "Bu havola band, boshqa ism tanlang." : "Saqlab boʻlmadi (yangi SQL ishga tushirilganmi?).",
    };
  }

  refresh();
  return {
    status: "success",
    message: `${fullName} qoʻshildi: ${partnerUrlLabel(slug)}${slug !== wanted ? " («" + wanted + "» band edi)" : ""}`,
  };
}

/** Havolani vaqtincha o'chirish / yoqish. */
export async function togglePartner(fd: FormData) {
  await guard();
  await createAdminClient()
    .from("partners")
    .update({ is_active: fd.get("active") === "1" })
    .eq("id", String(fd.get("id") ?? ""));
  refresh();
}

/** Hamkorni o'chirish: havolasi, undan kelgan barcha arizalar (izoh va tarix bilan) va unga bog'langan bot adminlari ham o'chadi. */
export async function deletePartner(id: string): Promise<{ ok: boolean; message: string }> {
  const admin = await requireAdmin();
  if (!canWrite(admin)) return { ok: false, message: "Sizda ruxsat yoʻq." };

  const db = createAdminClient();
  const { count, error: appsError } = await db
    .from("partner_applications")
    .delete({ count: "exact" })
    .eq("partner_id", id);
  if (appsError) return { ok: false, message: "Arizalarni oʻchirib boʻlmadi." };

  const { error } = await db.from("partners").delete().eq("id", id);
  if (error) return { ok: false, message: "Hamkorni oʻchirib boʻlmadi." };

  refresh();
  return { ok: true, message: `Hamkor va uning ${count ?? 0} ta arizasi oʻchirildi.` };
}
