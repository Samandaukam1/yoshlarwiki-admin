import "server-only";

import { emptyAnswers, sanitizeAnswers, type AnketaAnswers } from "./anketa";
import { profileUrlFor, type Anketa } from "./anketa-server";
import { postToChannel } from "./channel-post";
import { createAdminClient } from "./supabase/admin";

/**
 * Nomzodlar ro'yxatidan kanalga post (ESKI shablon — src/assets/post/template.jpg).
 *
 * Nomzod anketa orqali kelgan bo'lsa — o'sha anketa ishlatiladi (post xuddi
 * anketadan chiqqandek bo'ladi). Qo'lda qo'shilgan nomzod uchun profil
 * maʼlumotlaridan anketa ko'rinishidagi obyekt yasaladi — rasm va matn bir xil
 * qoidalar bilan chiqadi.
 */

type Db = ReturnType<typeof createAdminClient>;

/**
 * Post uchun anketa ko'rinishidagi obyekt.
 *
 * ASOSIY MANBA — NOMZOD PROFILI (barcha tahrirlar Nomzodlar bo'limida qilinadi):
 * ism, tug'ilgan sana/joy, faoliyat, haqida, ta'lim, tajriba, yutuqlar, loyihalar
 * va rasm profildan olinadi. Nomzod anketa orqali kelgan bo'lsa — anketadagi
 * qo'shimcha maydonlar (jins, ijtimoiy tarmoqlar va h.k.) saqlanadi, post
 * havolasi va Storage yo'li ham o'sha anketaniki bo'ladi.
 */
export async function anketaForCandidate(db: Db, id: string) {
  const { data: candidate } = await db.from("candidates").select("*").eq("id", id).maybeSingle();
  if (!candidate) return { error: "Nomzod topilmadi." } as const;
  if (candidate.status !== "published") return { error: "Profil saytda nashr etilmagan." } as const;
  if (!candidate.portrait_url) return { error: "Profil rasmi yoʻq." } as const;

  const sources = await Promise.all([
      db
        .from("anketalar")
        .select("*")
        .eq("candidate_id", id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      db.from("candidate_education").select("*").eq("candidate_id", id).order("sort_order"),
      db.from("candidate_experience").select("*").eq("candidate_id", id).order("sort_order"),
      db.from("candidate_achievements").select("*").eq("candidate_id", id).order("sort_order"),
      db.from("candidate_projects").select("*").eq("candidate_id", id).order("sort_order"),
      candidate.region_id
        ? db.from("regions").select("name").eq("id", candidate.region_id).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

  if (sources.some(result => "error" in result && result.error)) return {error:"Profil maʼlumotlarini toʻliq yuklab boʻlmadi. Telegram posti oʻzgartirilmadi. Qayta urinib koʻring."} as const;
  const [{data:linked},{data:education},{data:experience},{data:achievements},{data:projects},region] = sources;

  const base: AnketaAnswers = linked
    ? sanitizeAnswers(linked.answers_fixed ?? linked.answers)
    : emptyAnswers(candidate.full_name);

  const a: AnketaAnswers = {
    ...base,
    full_name: candidate.full_name,
    birth_date: candidate.birth_date ?? "",
    birth_place: candidate.birth_place || region.data?.name || "",
    activity: candidate.activity_field || (/…|\.\.\./.test(candidate.title ?? "") ? base.activity : candidate.title) || base.activity || "",
    about: candidate.about || candidate.intro || "",
    study_place: education?.[0]?.institution ?? "",
    study_status: (education?.[0]?.study_status === "studying" || education?.[0]?.study_status === "graduated" ? education[0].study_status : "") || (education?.[0]?.is_current ? "studying" : education?.[0]?.end_year ? "graduated" : ""),
    study_direction: education?.[0]?.degree || candidate.direction || candidate.specialization || "",
    experience: (experience ?? []).map((x) => ({
      year: x.year_label === "—" ? "" : x.year_label,
      title: x.title,
      description: x.description ?? "",
    })),
    achievements: (achievements ?? []).map((x) => ({ title: x.title, year: x.year ? String(x.year) : "" })),
    projects: (projects ?? []).map((x) => ({ title: x.title, url: x.url ?? "", description: x.description ?? "" })),
  };
  // Profilda to'ldirilgan bo'lim endi "ma'lumot yo'q" emas.
  a.skipped = base.skipped.filter((key) => {
    if (key === "achievements") return !a.achievements.length;
    if (key === "experience") return !a.experience.length;
    if (key === "projects") return !a.projects.length;
    if (key === "study") return !a.study_place.trim();
    if (key === "activity") return !a.activity.trim();
    if (key === "about") return !a.about.trim();
    if (key === "birth") return !a.birth_date && !a.birth_place.trim();
    return true;
  });

  const profileUrl = profileUrlFor(candidate.slug);
  const now = new Date().toISOString();

  if (linked) {
    // Rasm profilnikidan; fonsiz nusxa faqat o'sha rasmning o'zi bo'lsa ishlatiladi.
    const samePhoto = linked.photo_url === candidate.portrait_url;
    const anketa = {
      ...linked,
      full_name: candidate.full_name,
      answers: a,
      answers_fixed: a,
      photo_url: candidate.portrait_url,
      photo_white_url: samePhoto ? linked.photo_white_url : null,
      post_url: candidate.post_url ?? linked.post_url,
      post_image_url: candidate.post_image_url ?? linked.post_image_url,
      profile_url: profileUrl,
    } as Anketa;
    return { candidate, anketa, real: true } as const;
  }

  const synthetic = {
    id: candidate.id, // Storage yo'li: anketa/<nomzod id>/post-….png
    full_name: candidate.full_name,
    gender: candidate.gender ?? "erkak",
    status: "nashr_etildi",
    answers: a,
    answers_fixed: null,
    seo: null,
    photo_url: candidate.portrait_url,
    photo_path: null,
    photo_white_url: null,
    post_url: candidate.post_url,
    post_image_url: candidate.post_image_url,
    profile_url: profileUrl,
    candidate_id: candidate.id,
    current_step: 0,
    expires_at: now,
    created_at: candidate.created_at,
    updated_at: now,
  } as unknown as Anketa;

  return { candidate, anketa: synthetic, real: false } as const;
}

/**
 * Kanalga post. `update: true` — mavjud post (rasm va matn) tahrirlanadi, havola o'zgarmaydi;
 * post hali bo'lmasa yoki tahrirlab bo'lmasa — yangi post yuboriladi.
 */
export async function sendCandidatePost(
  id: string,
  options: { update?: boolean } = {},
): Promise<{ ok: true; url: string; imageUrl: string | null; updated: boolean } | { ok: false; message: string; retryAfter?:number }> {
  const db = createAdminClient();
  const found = await anketaForCandidate(db, id);
  if ("error" in found) return { ok: false, message: found.error ?? "Xato." };

  const { candidate, anketa, real } = found;
  const profileUrl = profileUrlFor(candidate.slug);
  const post = await postToChannel(anketa, profileUrl, { update: options.update });
  if (!post.ok) return { ok: false, message: post.message };

  const now = new Date().toISOString();
  await db
    .from("candidates")
    .update({ post_url: post.url, post_image_url: post.imageUrl, posted_at: now })
    .eq("id", candidate.id);

  // Anketadagi post havolasi ham yangisiga — keyingi tahrirlar shu postni yangilaydi.
  if (real) {
    await db
      .from("anketalar")
      .update({
        post_url: post.url,
        post_image_url: post.imageUrl ?? anketa.post_image_url,
        profile_url: profileUrl,
      })
      .eq("id", anketa.id);
  }

  return { ok: true, url: post.url, imageUrl: post.imageUrl, updated: !!anketa.post_url && post.url === anketa.post_url };
}
