"use server";
import { revalidatePath } from "next/cache";
import { canWrite, requireAdmin } from "@/lib/auth";
import { scanProfiles } from "@/lib/profile-audit";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/lib/supabase/database.types";
export async function scan() {
  const admin = await requireAdmin();
  if (!canWrite(admin)) throw new Error("Ruxsat yoʻq.");
  return await scanProfiles();
}
export async function correctProfile(id: string, version: string) {
  const admin = await requireAdmin();
  if (!canWrite(admin)) return { ok: false, message: "Ruxsat yoʻq." };
  // Recompute on the server; never trust client supplied replacement text.
  const profile = (await scanProfiles(id)).find((p) => p.id === id);
  if (!profile || profile.updated_at !== version)
    return { ok: false, message: "Profil oʻzgargan. Qayta tekshiring." };
  if (!profile.changes.length)
    return { ok: true, message: "Xatolik qolmagan." };
  const patch = Object.fromEntries(
    profile.changes.filter((c) => !c.table).map((c) => [c.field, c.after]),
  );
  const { error } = await createAdminClient().rpc("admin_correct_profile", {
    p_member: id,
    p_version: version,
    p_changes: patch as Json,
    p_related: profile.changes.filter((c) => c.table) as unknown as Json,
  });
  if (error)
    return {
      ok: false,
      message: "Tuzatilmadi. Avvalgi maʼlumotlar saqlandi. Qayta tekshiring.",
    };
  revalidatePath(`/nomzodlar/${id}`);
  return { ok: true, message: "Tuzatildi. Asl nusxa zaxiraga olindi." };
}
