"use server";

import { addMonths } from "@/lib/candidate-account";
import { ensureMembership } from "@/lib/membership";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { canWrite, requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { CANDIDATE_STATUSES, slugify, type CandidateStatus } from "@/lib/constants";
import type { CmsResult } from "./types";
import { readablePostError } from "@/lib/post-errors";
import { sendCandidatePost } from "@/lib/candidate-post";
import { profileUrlFor } from "@/lib/anketa-server";
import { applyCandidatePhoto, createCandidatePhotoUploadUrl } from "@/lib/candidate-photo";

/* ------------------------------------------------------------------ */
/* Yordamchilar                                                       */
/* ------------------------------------------------------------------ */

async function guard() {
  const admin = await requireAdmin();
  if (!canWrite(admin)) throw new Error("forbidden");
  return admin;
}

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function nullable(formData: FormData, key: string): string | null {
  return text(formData, key) || null;
}

function number(formData: FormData, key: string): number | null {
  const raw = text(formData, key);
  if (!raw) return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Slug bandligini tekshirib, bo'sh variantini qaytaradi. */
async function uniqueSlug(
  supabase: Awaited<ReturnType<typeof createClient>>,
  base: string,
  ignoreId?: string,
): Promise<string> {
  const root = slugify(base) || "nomzod";
  let candidate = root;
  let n = 1;

  for (;;) {
    let query = supabase.from("candidates").select("id").eq("slug", candidate);
    if (ignoreId) query = query.neq("id", ignoreId);
    const { data } = await query.maybeSingle();
    if (!data) return candidate;
    n += 1;
    candidate = `${root}-${n}`;
  }
}

/* ------------------------------------------------------------------ */
/* Telegram postni avtomatik yangilash                                */
/* ------------------------------------------------------------------ */

/** Telegram yangilash natijasini saqlash javobiga qoʻshadi. */
async function refreshTelegramPost(id: string) {
  try {
    const { data, error } = await createAdminClient()
      .from("candidates").select("status, post_url").eq("id", id).maybeSingle();
    if (error) return { ok: false, message: "Telegram post maʼlumotini tekshirib boʻlmadi. Qayta urinib koʻring." };
    if (!data?.post_url || data.status !== "published") return { ok: true, message: "" };
    const result = await sendCandidatePost(id, { update: true });
    if (result.ok) return { ok: true, message: "Telegram’dagi eski post yangilandi." };
    console.warn("[post] yangilanmadi", id, result.message);
    return { ok: false, message: readablePostError(result.message) };
  } catch (error) {
    console.error("[post] yangilash xatosi", id, error);
    return { ok: false, message: "Telegram postini yangilashda ulanish xatosi yuz berdi. Birozdan soʻng qayta urinib koʻring." };
  }
}


/* ------------------------------------------------------------------ */
/* Nomzod yaratish                                                    */
/* ------------------------------------------------------------------ */


export async function saveCandidate(
  _previous: CmsResult,
  formData: FormData,
): Promise<CmsResult> {
  await guard();
  const id = text(formData, "id");
  const fullName = text(formData, "full_name");

  if (fullName.length < 2) {
    return { status: "error", field: "full_name", message: "Ism familiyani kiriting." };
  }

  const supabase = await createClient();
  const { data: before } = await supabase.from("candidates").select("slug").eq("id", id).maybeSingle();
  const requestedSlug = text(formData, "slug") || fullName;
  // Slug o'zgarmagan bo'lsa — o'zi qoladi (raqamli qo'shimchasi bilan ham).
  const slug =
    before && slugify(requestedSlug) === before.slug ? before.slug : await uniqueSlug(supabase, requestedSlug, id);

  const keywords = text(formData, "keywords")
    .split(",")
    .map((word) => word.trim())
    .filter(Boolean);

  const { error } = await supabase
    .from("candidates")
    .update({
      full_name: fullName,
      slug,
      title: nullable(formData, "title"),
      intro: nullable(formData, "intro"),
      about: nullable(formData, "about"),
      portrait_alt: nullable(formData, "portrait_alt"),
      video_url: nullable(formData, "video_url"),
      birth_date: nullable(formData, "birth_date"),
      birth_place: nullable(formData, "birth_place"),
      specialization: nullable(formData, "specialization"),
      direction: nullable(formData, "direction"),
      activity_field: nullable(formData, "activity_field"),
      region_id: nullable(formData, "region_id"),
      primary_category_id: nullable(formData, "primary_category_id"),
      years_experience: number(formData, "years_experience"),
      projects_count: number(formData, "projects_count"),
      is_featured: formData.get("is_featured") === "on",
      sort_order: number(formData, "sort_order") ?? 0,
      seo_title: nullable(formData, "seo_title"),
      seo_description: nullable(formData, "seo_description"),
      og_title: nullable(formData, "og_title"),
      og_description: nullable(formData, "og_description"),
      og_image_url: nullable(formData, "og_image_url"),
      canonical_url: nullable(formData, "canonical_url"),
      keywords,
      no_index: formData.get("no_index") === "on",
    })
    .eq("id", id);

  if (error) {
    return { status: "error", message: "Saqlashda xatolik yuz berdi." };
  }

  // Havola o'zgargan bo'lsa — bog'langan anketadagi profil havolasi ham yangisiga.
  // Eski havola saytda ochilmay qoladi (yo'naltirish yo'q).
  const slugChanged = !!before && before.slug !== slug;
  if (slugChanged) {
    await createAdminClient().from("anketalar").update({ profile_url: profileUrlFor(slug) }).eq("candidate_id", id);
  }

  const postRefreshing = await refreshTelegramPost(id);

  revalidatePath(`/nomzodlar/${id}`);
  revalidatePath(`/postlar/${id}`);
  revalidatePath("/postlar");
  revalidatePath("/nomzodlar");
  const parts = [
    slugChanged ? `Saqlandi. Yangi havola: /yoshlar/${slug} (eskisi endi ochilmaydi).` : `Saqlandi. Havola: /yoshlar/${slug}`,
    postRefreshing.message,
  ];
  return { status: postRefreshing.ok ? "success" : "warning", message: parts.filter(Boolean).join(" ") };
}

/* ------------------------------------------------------------------ */
/* Holatni o'zgartirish                                               */
/* ------------------------------------------------------------------ */

export async function setCandidateStatus(
  _previous: CmsResult,
  formData: FormData,
): Promise<CmsResult> {
  await guard();
  const id = text(formData, "id");
  const next = text(formData, "status");

  if (!CANDIDATE_STATUSES.includes(next as CandidateStatus)) {
    return { status: "error", message: "Notoʻgʻri holat." };
  }

  if(next==="published")await ensureMembership(id);
  const supabase = await createClient();
  const { error } = await supabase
    .from("candidates")
    .update({ status: next as CandidateStatus })
    .eq("id", id);

  if (error) {
    return { status: "error", message: "Holatni oʻzgartirib boʻlmadi." };
  }

  revalidatePath(`/nomzodlar/${id}`);
  revalidatePath(`/postlar/${id}`);
  revalidatePath("/postlar");
  revalidatePath("/nomzodlar");
  return { status: "success", message: "Holat yangilandi." };
}

export async function deleteCandidate(formData: FormData) {
  await guard();
  const id = String(formData.get("id") ?? "");
  const supabase = await createClient();
  await supabase.from("candidates").delete().eq("id", id);
  revalidatePath("/nomzodlar");
  redirect("/nomzodlar");
}

/* ------------------------------------------------------------------ */
/* Bog'liq bo'limlar                                                  */
/* ------------------------------------------------------------------ */

type SectionTable =
  | "candidate_education"
  | "candidate_experience"
  | "candidate_achievements"
  | "candidate_projects"
  | "candidate_social_links";

const SECTION_TABLES: SectionTable[] = [
  "candidate_education",
  "candidate_experience",
  "candidate_achievements",
  "candidate_projects",
  "candidate_social_links",
];

/** Bo'lim uchun yangi yozuv qo'shadi. */
export async function addSectionItem(
  _previous: CmsResult,
  formData: FormData,
): Promise<CmsResult> {
  await guard();

  const table = text(formData, "table") as SectionTable;
  const candidateId = text(formData, "candidate_id");

  if (!SECTION_TABLES.includes(table)) {
    return { status: "error", message: "Notoʻgʻri boʻlim." };
  }

  const supabase = await createClient();
  const sortOrder = number(formData, "sort_order") ?? 0;
  let payload: Record<string, unknown> = {
    candidate_id: candidateId,
    sort_order: sortOrder,
  };

  if (table === "candidate_education") {
    const institution = text(formData, "institution");
    if (!institution) {
      return { status: "error", message: "Oʻquv muassasasi nomini kiriting." };
    }
    payload = {
      ...payload,
      institution,
      degree: nullable(formData, "degree"),
      level: nullable(formData, "level"),
      start_year: number(formData, "start_year"),
      end_year: number(formData, "end_year"),
      study_status: ["studying", "graduated"].includes(text(formData, "study_status")) ? text(formData, "study_status") : null,
      is_current: text(formData, "study_status") === "studying",
    };
  } else if (table === "candidate_experience") {
    const title = text(formData, "title");
    const yearLabel = text(formData, "year_label");
    if (!title || !yearLabel) {
      return { status: "error", message: "Yil va nomni kiriting." };
    }
    payload = {
      ...payload,
      year_label: yearLabel,
      title,
      subtitle: nullable(formData, "subtitle"),
      description: nullable(formData, "description"),
    };
  } else if (table === "candidate_achievements") {
    const title = text(formData, "title");
    if (!title) return { status: "error", message: "Yutuq nomini kiriting." };
    payload = { ...payload, title, year: number(formData, "year") };
  } else if (table === "candidate_projects") {
    const title = text(formData, "title");
    if (!title) return { status: "error", message: "Loyiha nomini kiriting." };
    payload = {
      ...payload,
      title,
      description: nullable(formData, "description"),
      image_url: nullable(formData, "image_url"),
      url: nullable(formData, "url"),
      is_active: true,
    };
  } else {
    const platform = text(formData, "platform");
    const url = text(formData, "url");
    if (!platform || !/^https?:\/\//i.test(url)) {
      return {
        status: "error",
        message: "Platformani tanlang va toʻliq havola (https://) kiriting.",
      };
    }
    payload = { ...payload, platform, url };
  }

  // @ts-expect-error — jadval nomi ish vaqtida tanlanadi, yuqorida tekshirilgan.
  const { error } = await supabase.from(table).insert(payload);

  if (error) {
    return { status: "error", message: "Qoʻshib boʻlmadi. Maydonlarni tekshiring." };
  }

  const postRefreshing = await refreshTelegramPost(candidateId);
  revalidatePath(`/nomzodlar/${candidateId}`);
  return {
    status: postRefreshing.ok ? "success" : "warning",
    message: `Qoʻshildi. ${postRefreshing.message}`.trim(),
  };
}

/** Bo'limdagi yozuvni o'chiradi. */
export async function deleteSectionItem(_previous: CmsResult, formData: FormData): Promise<CmsResult> {
  await guard();
  const table = String(formData.get("table") ?? "") as SectionTable;
  const id = text(formData, "id"), candidateId = text(formData, "candidate_id");
  if (!SECTION_TABLES.includes(table) || !/^[0-9a-f-]{36}$/i.test(id) || !/^[0-9a-f-]{36}$/i.test(candidateId)) {
    return {status:"error",message:"Oʻchiriladigan yozuv notoʻgʻri."};
  }
  const supabase = await createClient();
  const {data,error} = await supabase.from(table).delete().eq("id",id).eq("candidate_id",candidateId).select("id");
  if(error || !data?.length) return {status:"error",message:"Yozuv oʻchirilmadi. Sahifani yangilab qayta urinib koʻring."};
  const post = await refreshTelegramPost(candidateId);
  revalidatePath(`/nomzodlar/${candidateId}`);
  return {status:post.ok ? "success" : "warning",message:`Yozuv oʻchirildi. ${post.message}${post.ok ? "" : " Postlar boʻlimidagi «Rasm va matnni yangilash» tugmasini bosing."}`.trim()};
}

/* ------------------------------------------------------------------ */
/* Kategoriyalar biriktirish                                          */
/* ------------------------------------------------------------------ */

export async function setCandidateCategories(
  _previous: CmsResult,
  formData: FormData,
): Promise<CmsResult> {
  await guard();
  const candidateId = text(formData, "candidate_id");
  const selected = formData.getAll("category_ids").map(String).filter(Boolean);

  const supabase = await createClient();
  await supabase.from("candidate_categories").delete().eq("candidate_id", candidateId);

  if (selected.length > 0) {
    const { error } = await supabase.from("candidate_categories").insert(
      selected.map((categoryId) => ({
        candidate_id: candidateId,
        category_id: categoryId,
      })),
    );
    if (error) {
      return { status: "error", message: "Kategoriyalarni saqlab boʻlmadi." };
    }
  }

  revalidatePath(`/nomzodlar/${candidateId}`);
  return { status: "success", message: "Kategoriyalar yangilandi." };
}

/* ------------------------------------------------------------------ */
/* Profil rasmi: almashtirish (foni brauzerda avtomatik kesiladi)     */
/* ------------------------------------------------------------------ */

export async function createCandidatePhotoUpload(
  id: string,
  mime: string,
  size: number,
  variant: "portrait" | "white",
): Promise<{ ok: true; path: string; uploadToken: string } | { ok: false; message: string; retryAfter?:number }> {
  await guard();
  return createCandidatePhotoUploadUrl(id, mime, size, variant);
}

/** Yangi rasm saqlanadi → profil, bog'langan anketa va (bo'lsa) kanaldagi post avtomatik yangilanadi. */
export async function confirmCandidatePhoto(id: string, path: string, whitePath: string | null) {
  await guard();
  const res = await applyCandidatePhoto(id, path, whitePath);
  revalidatePath(`/nomzodlar/${id}`);
  revalidatePath(`/postlar/${id}`);
  revalidatePath("/postlar");
  revalidatePath("/nomzodlar");
  revalidatePath("/anketalar");
  return res;
}

/* ------------------------------------------------------------------ */
/* Kanalga post (eski shablon) — bittadan, ro'yxatdan ommaviy         */
/* ------------------------------------------------------------------ */

export async function sendCandidatePostAction(
  id: string,
  update = false,
): Promise<{ ok: true; url: string; imageUrl: string | null; updated: boolean } | { ok: false; message: string; retryAfter?:number }> {
  await guard();
  const result = await sendCandidatePost(id, { update });
  revalidatePath("/nomzodlar");
  revalidatePath(`/nomzodlar/${id}`);
  revalidatePath(`/postlar/${id}`);
  revalidatePath("/postlar");
  revalidatePath("/anketalar");
  return result.ok ? result : {...result,message:readablePostError(result.message)};
}

/** «Barchasi»: nashr etilgan barcha nomzodlar (ro'yxatda ko'rinmaganlari ham). */
export async function listPublishedCandidateIds(onlyNotPosted: boolean): Promise<string[]> {
  await guard();
  const supabase = await createClient();
  let query = supabase
    .from("candidates")
    .select("id")
    .eq("status", "published")
    .order("published_at", { ascending: true })
    .limit(2000);
  if (onlyNotPosted) query = query.is("post_url", null);
  const { data } = await query;
  return (data ?? []).map((row) => row.id);
}

/* ------------------------------------------------------------------ */
/* VIP profil: nomzod kabinetda o'z dizaynini tanlay oladi            */
/* ------------------------------------------------------------------ */

export async function setCandidateVip(id: string, vip: boolean, months=1): Promise<{ ok: boolean; message: string }> {
  await guard();
  // Hisob muddati ham yangilanadi (VIP dizayn faqat muddat ichida ko'rinadi).
  if (![1,3,6].includes(months)) return {ok:false,message:"VIP muddati: 1, 3 yoki 6 oy."};
  const db=createAdminClient();
  const {data:account}=await db.from("candidate_accounts").select("expires_at,frozen_at").eq("candidate_id",id).maybeSingle();
  if(vip && (!account || account.frozen_at || Date.parse(account.expires_at)<=Date.now())) return {ok:false,message:"Avval asosiy aʼzolikni faollashtiring."};
  const now=new Date();
  const {data:profile}=await db.from("candidates").select("is_vip,vip_until,vip_started_at").eq("id",id).maybeSingle();
  if(!profile)return {ok:false,message:"Aʼzo topilmadi."};
  const continuing=vip && profile.is_vip && !!profile.vip_until && Date.parse(profile.vip_until)>now.getTime();
  const from=continuing?new Date(profile.vip_until!):now;
  const {error}=await db.from("candidates").update({is_vip:vip,vip_started_at:vip?(continuing?(profile.vip_started_at||now.toISOString()):now.toISOString()):null,vip_until:vip?addMonths(from,months).toISOString():null,...(!vip?{vip_theme:"default"}:{})}).eq("id",id);
  if(error) return {ok:false,message:"VIP holati saqlanmadi."};
  await db.from("member_notifications").insert({member_id:id,kind:vip?"vip_started":"vip_ended",title:vip?"VIP aʼzolik faollashtirildi.":"VIP aʼzolik bekor qilindi.",href:"/kabinet?bolim=vip"});
  revalidatePath(`/nomzodlar/${id}`);
  revalidatePath(`/postlar/${id}`);
  revalidatePath("/postlar");
  revalidatePath("/nomzodlar");
  revalidatePath("/hisob");
  return {
    ok: true,
    message: vip
      ? "VIP yoqildi: nomzod kabinetda oʻz dizaynini tanlay oladi."
      : "VIP oʻchirildi: profil oddiy dizaynda koʻrinadi.",
  };
}

export async function setEducationStatus(_prev: CmsResult, fd: FormData): Promise<CmsResult> {
  const admin = await requireAdmin();
  if (!canWrite(admin)) return {status:"error",message:"Sizda ruxsat yoʻq."};
  const id = text(fd,"candidate_id"), educationId = text(fd,"education_id"), status = text(fd,"study_status");
  if (!["", "studying", "graduated"].includes(status)) return {status:"error",message:"Taʼlim holatini tanlang."};
  const db = createAdminClient();
  const {data,error} = await db.from("candidate_education").update({study_status:status || null,is_current:status === "studying"}).eq("id",educationId).eq("candidate_id",id).select("id").maybeSingle();
  if(error || !data) return {status:"error",message:"Taʼlim holati saqlanmadi."};
  revalidatePath(`/nomzodlar/${id}`);
  revalidatePath(`/postlar/${id}`);
  revalidatePath("/postlar");
  const post = await refreshTelegramPost(id);
  return {status:post && !post.ok ? "warning" : "success",message:`Taʼlim holati saqlandi. ${post?.message || ""}`};
}
