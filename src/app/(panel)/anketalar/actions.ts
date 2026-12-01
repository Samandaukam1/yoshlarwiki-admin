"use server";

import { revalidatePath } from "next/cache";

import { canWrite, requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Anketalar bo'limi — faqat statistik ro'yxat. Bu yerda yagona amal: o'chirish.
 * Anketa o'chirilsa ham nomzod profili (Nomzodlar bo'limi) o'z joyida qoladi.
 */
export async function deleteAnketa(id: string): Promise<{ ok: boolean; message: string }> {
  const admin = await requireAdmin();
  if (!canWrite(admin)) return { ok: false, message: "Sizda ruxsat yoʻq." };

  const db = createAdminClient();
  const { data: anketa } = await db
    .from("anketalar")
    .select("id, candidate_id, photo_path")
    .eq("id", id)
    .maybeSingle();
  if (!anketa) return { ok: false, message: "Anketa topilmadi." };

  // Rasm profilga bog'lanmagan bo'lsagina o'chiriladi — aks holda nomzod rasmi saqlanadi.
  if (anketa.photo_path && !anketa.candidate_id) {
    await db.storage.from("portraits").remove([anketa.photo_path]);
  }
  await db.from("anketa_links").delete().eq("anketa_id", anketa.id);
  const { error } = await db.from("anketalar").delete().eq("id", anketa.id);
  if (error) return { ok: false, message: "Oʻchirilmadi." };

  revalidatePath("/anketalar");
  revalidatePath("/nomzodlar");
  return { ok: true, message: "Anketa oʻchirildi. Nomzod profili saqlanib qoldi." };
}
