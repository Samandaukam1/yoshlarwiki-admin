"use server";

import { revalidatePath } from "next/cache";

import type { HamkorResult } from "../types";
import { canWrite, requireAdmin } from "@/lib/auth";
import { APPLICATION_STATUSES, type ApplicationStatus } from "@/lib/constants";
import { createClient } from "@/lib/supabase/server";

function refresh(id?: string) {
  revalidatePath("/hamkorlar", "layout");
  if (id) revalidatePath(`/hamkorlar/arizalar/${id}`);
}

/** Hamkor arizasi statusini o'zgartiradi (tarix trigger orqali yoziladi). */
export async function updatePartnerStatus(_prev: HamkorResult, fd: FormData): Promise<HamkorResult> {
  const admin = await requireAdmin();
  if (!canWrite(admin)) return { status: "error", message: "Sizda oʻzgartirish uchun ruxsat yoʻq." };

  const id = String(fd.get("id") ?? "");
  const next = String(fd.get("status") ?? "");
  if (!APPLICATION_STATUSES.includes(next as never)) return { status: "error", message: "Notoʻgʻri status." };

  const patch: { status: ApplicationStatus; contacted_at?: string } = { status: next as ApplicationStatus };
  if (next === "boglanildi") patch.contacted_at = new Date().toISOString();

  const supabase = await createClient();
  const { error } = await supabase.from("partner_applications").update(patch).eq("id", id);
  if (error) return { status: "error", message: "Statusni saqlab boʻlmadi." };

  refresh(id);
  return { status: "success", message: "Status yangilandi." };
}

/** Ichki izoh. */
export async function addPartnerNote(_prev: HamkorResult, fd: FormData): Promise<HamkorResult> {
  const admin = await requireAdmin();
  if (!canWrite(admin)) return { status: "error", message: "Sizda izoh qoldirish uchun ruxsat yoʻq." };

  const id = String(fd.get("id") ?? "");
  const body = String(fd.get("body") ?? "").trim();
  if (body.length < 2) return { status: "error", message: "Izoh juda qisqa." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("partner_application_notes")
    .insert({ application_id: id, author_id: admin.id, body: body.slice(0, 4000) });
  if (error) return { status: "error", message: "Izohni saqlab boʻlmadi." };

  refresh(id);
  return { status: "success", message: "Izoh qoʻshildi." };
}

/** Nomzod qoralamasiga aylantirish. */
export async function convertPartnerApplication(_prev: HamkorResult, fd: FormData): Promise<HamkorResult> {
  const admin = await requireAdmin();
  if (!canWrite(admin)) return { status: "error", message: "Sizda bu amal uchun ruxsat yoʻq." };

  const id = String(fd.get("id") ?? "");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("convert_partner_application_to_candidate", { p_application_id: id });
  if (error) return { status: "error", message: "Aylantirishda xatolik yuz berdi." };

  const result = data as unknown as { ok: boolean; already?: boolean; candidate_id?: string; error?: string };
  if (!result?.ok) return { status: "error", message: result?.error ?? "Aylantirib boʻlmadi." };

  refresh(id);
  revalidatePath("/nomzodlar");
  return {
    status: "success",
    message: result.already ? "Bu ariza allaqachon nomzodga aylantirilgan." : "Nomzod qoralamasi yaratildi.",
    candidateId: result.candidate_id,
  };
}

/** Bitta arizani o'chirish. */
export async function deletePartnerApplication(id: string): Promise<{ ok: boolean; message: string }> {
  const admin = await requireAdmin();
  if (!canWrite(admin)) return { ok: false, message: "Sizda ruxsat yoʻq." };

  const supabase = await createClient();
  const { error } = await supabase.from("partner_applications").delete().eq("id", id);
  if (error) return { ok: false, message: "Oʻchirib boʻlmadi." };

  refresh();
  return { ok: true, message: "Ariza oʻchirildi." };
}

/** Arizalarni tozalash: `partnerId` berilsa — faqat o'sha hamkorniki, aks holda barcha hamkor arizalari. */
export async function clearPartnerApplications(partnerId: string | null): Promise<{ ok: boolean; message: string }> {
  const admin = await requireAdmin();
  if (!canWrite(admin)) return { ok: false, message: "Sizda ruxsat yoʻq." };

  const supabase = await createClient();
  let query = supabase.from("partner_applications").delete({ count: "exact" });
  query = partnerId && /^[0-9a-f-]{36}$/.test(partnerId) ? query.eq("partner_id", partnerId) : query.not("id", "is", null);
  const { count, error } = await query;
  if (error) return { ok: false, message: "Arizalarni oʻchirib boʻlmadi." };

  refresh();
  return { ok: true, message: `${count ?? 0} ta ariza oʻchirildi.` };
}
