import "server-only";

import { sanitizeAnswers, type AnketaAnswers } from "./anketa";
import { profileUrlFor, uniqueSlug } from "./anketa-server";
import { slugify } from "./constants";
import { readablePostError } from "./post-errors";
import { sendCandidatePost } from "./candidate-post";
import { createAdminClient } from "./supabase/admin";
import { isVipTheme, type VipTheme } from "./vip-theme";

/**
 * Nomzod kabineti: o'z profilini o'qish va saqlash.
 * Faqat ma'lumot maydonlari o'zgaradi — SEO, OpenGraph, kategoriya, holat va
 * boshqa admin maydonlariga tegilmaydi. F.I.Sh o'zgarsa havola (slug) ham
 * yangisiga almashadi, eski havola ochilmay qoladi.
 */

export type KabinetEducation = { institution: string; degree: string; start_year: string; end_year: string };
export type KabinetExperience = { year_label: string; title: string; description: string };
export type KabinetAchievement = { title: string; year: string; description: string };
export type KabinetProject = { title: string; url: string; description: string };
export type KabinetSocial = { platform: string; url: string };

export type KabinetProfile = {
  full_name: string;
  title: string;
  intro: string;
  about: string;
  birth_date: string;
  birth_place: string;
  activity_field: string;
  direction: string;
  specialization: string;
  years_experience: string;
  video_url: string;
  education: KabinetEducation[];
  experience: KabinetExperience[];
  achievements: KabinetAchievement[];
  projects: KabinetProject[];
  socials: KabinetSocial[];
};

export type KabinetView = {
  profile: KabinetProfile;
  slug: string;
  status: string;
  profileUrl: string;
  portraitUrl: string | null;
  postUrl: string | null;
  login: string;
  expiresAt: string;
  isVip: boolean;
  vipTheme: VipTheme;
};

export const SOCIAL_PLATFORMS = ["telegram", "instagram", "linkedin", "facebook", "youtube", "github", "tiktok", "x", "website"];

/* ------------------------------------------------------------------ */
/* Tozalash (kiritilgan ma'lumotlar)                                  */
/* ------------------------------------------------------------------ */

const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+$/g, "").trim().slice(0, max) : "");
const line = (v: unknown, max: number) => str(v, max).replace(/\s+/g, " ");
const list = <T>(v: unknown, map: (x: Record<string, unknown>) => T, keep: (x: T) => boolean, max = 20): T[] =>
  Array.isArray(v)
    ? v
        .filter((x): x is Record<string, unknown> => !!x && typeof x === "object")
        .map(map)
        .filter(keep)
        .slice(0, max)
    : [];

function cleanUrl(raw: string): string {
  const v = raw.trim();
  if (!v) return "";
  const url = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString().slice(0, 500) : "";
  } catch {
    return "";
  }
}

const SOCIAL_BASE: Record<string, string> = {
  telegram: "https://t.me/",
  instagram: "https://instagram.com/",
  tiktok: "https://tiktok.com/@",
  x: "https://x.com/",
  github: "https://github.com/",
};

/** "@username" yoki havola → to'liq havola. */
function socialUrl(platform: string, raw: string): string {
  const v = raw.trim();
  if (!v) return "";
  if (!/[./]/.test(v) && SOCIAL_BASE[platform]) return `${SOCIAL_BASE[platform]}${v.replace(/^@+/, "")}`;
  return cleanUrl(v);
}

const year = (v: unknown) => {
  const s = str(v, 4).replace(/\D/g, "");
  return s.length === 4 ? s : "";
};

export function sanitizeProfile(raw: unknown): KabinetProfile {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const birth = str(r.birth_date, 10);
  const yearsExp = str(r.years_experience, 2).replace(/\D/g, "");

  return {
    full_name: line(r.full_name, 120),
    title: line(r.title, 160),
    intro: str(r.intro, 600),
    about: str(r.about, 6000),
    birth_date: /^\d{4}-\d{2}-\d{2}$/.test(birth) ? birth : "",
    birth_place: line(r.birth_place, 160),
    activity_field: line(r.activity_field, 160),
    direction: line(r.direction, 160),
    specialization: line(r.specialization, 160),
    years_experience: yearsExp,
    video_url: cleanUrl(str(r.video_url, 500)),
    education: list(
      r.education,
      (x) => ({
        institution: line(x.institution, 200),
        degree: line(x.degree, 200),
        start_year: year(x.start_year),
        end_year: year(x.end_year),
      }),
      (x) => !!x.institution,
    ),
    experience: list(
      r.experience,
      (x) => ({ year_label: line(x.year_label, 40), title: line(x.title, 200), description: str(x.description, 1500) }),
      (x) => !!x.title,
    ),
    achievements: list(
      r.achievements,
      (x) => ({ title: line(x.title, 240), year: year(x.year), description: str(x.description, 1000) }),
      (x) => !!x.title,
    ),
    projects: list(
      r.projects,
      (x) => ({ title: line(x.title, 200), url: cleanUrl(str(x.url, 500)), description: str(x.description, 1500) }),
      (x) => !!x.title,
    ),
    socials: list(
      r.socials,
      (x) => {
        const platform = SOCIAL_PLATFORMS.includes(String(x.platform)) ? String(x.platform) : "website";
        return { platform, url: socialUrl(platform, str(x.url, 500)) };
      },
      (x) => !!x.url,
      12,
    ),
  };
}

/* ------------------------------------------------------------------ */
/* O'qish                                                             */
/* ------------------------------------------------------------------ */

export async function loadKabinet(candidateId: string, login: string, expiresAt: string): Promise<KabinetView | null> {
  const db = createAdminClient();
  const { data: c } = await db.from("candidates").select("*").eq("id", candidateId).maybeSingle();
  if (!c) return null;

  const [{ data: education }, { data: experience }, { data: achievements }, { data: projects }, { data: socials }] =
    await Promise.all([
      db.from("candidate_education").select("*").eq("candidate_id", c.id).order("sort_order"),
      db.from("candidate_experience").select("*").eq("candidate_id", c.id).order("sort_order"),
      db.from("candidate_achievements").select("*").eq("candidate_id", c.id).order("sort_order"),
      db.from("candidate_projects").select("*").eq("candidate_id", c.id).order("sort_order"),
      db.from("candidate_social_links").select("*").eq("candidate_id", c.id).order("sort_order"),
    ]);

  return {
    slug: c.slug,
    status: c.status,
    profileUrl: profileUrlFor(c.slug),
    portraitUrl: c.portrait_url,
    postUrl: c.post_url,
    login,
    expiresAt,
    isVip: c.is_vip,
    vipTheme: isVipTheme(c.vip_theme) ? c.vip_theme : "default",
    profile: {
      full_name: c.full_name,
      title: c.title ?? "",
      intro: c.intro ?? "",
      about: c.about ?? "",
      birth_date: c.birth_date ?? "",
      birth_place: c.birth_place ?? "",
      activity_field: c.activity_field ?? "",
      direction: c.direction ?? "",
      specialization: c.specialization ?? "",
      years_experience: c.years_experience != null ? String(c.years_experience) : "",
      video_url: c.video_url ?? "",
      education: (education ?? []).map((x) => ({
        institution: x.institution,
        degree: x.degree ?? "",
        start_year: x.start_year ? String(x.start_year) : "",
        end_year: x.end_year ? String(x.end_year) : "",
      })),
      experience: (experience ?? []).map((x) => ({
        year_label: x.year_label === "—" ? "" : x.year_label,
        title: x.title,
        description: x.description ?? "",
      })),
      achievements: (achievements ?? []).map((x) => ({
        title: x.title,
        year: x.year ? String(x.year) : "",
        description: x.description ?? "",
      })),
      projects: (projects ?? []).map((x) => ({ title: x.title, url: x.url ?? "", description: x.description ?? "" })),
      socials: (socials ?? []).map((x) => ({ platform: x.platform, url: x.url })),
    },
  };
}

/* ------------------------------------------------------------------ */
/* Saqlash                                                            */
/* ------------------------------------------------------------------ */

const handleOf = (url: string) =>
  url
    .replace(/^https?:\/\/(www\.)?(t\.me|telegram\.me|instagram\.com)\//i, "")
    .replace(/[/?#].*$/, "")
    .replace(/^@+/, "");

/** Kabinetdagi o'zgarishlarni bog'langan anketaga ham yozamiz — post matni shundan yasaladi. */
function mergeIntoAnswers(prev: AnketaAnswers, p: KabinetProfile): AnketaAnswers {
  const tg = p.socials.find((x) => x.platform === "telegram");
  const ig = p.socials.find((x) => x.platform === "instagram");
  return {
    ...prev,
    full_name: p.full_name,
    birth_date: p.birth_date,
    birth_place: p.birth_place,
    activity: p.title || p.activity_field,
    about: p.about,
    extra: "",
    study_place: p.education[0]?.institution ?? "",
    study_direction: p.education[0]?.degree || p.direction || p.specialization,
    experience: p.experience.map((x) => ({ year: x.year_label, title: x.title, description: x.description })),
    achievements: p.achievements.map((x) => ({ title: x.title, year: x.year })),
    projects: p.projects.map((x) => ({ title: x.title, url: x.url, description: x.description })),
    telegram: tg ? `@${handleOf(tg.url)}` : "",
    instagram: ig ? `@${handleOf(ig.url)}` : "",
    socials: p.socials
      .filter((x) => x.platform !== "telegram" && x.platform !== "instagram")
      .map((x) => ({ platform: x.platform, url: x.url })),
    skipped: [],
  };
}

export async function saveKabinet(
  candidateId: string,
  raw: unknown,
): Promise<{ ok: boolean; message: string; warning?: boolean; slug?: string; postUrl?: string | null }> {
  const p = sanitizeProfile(raw);
  if (p.full_name.length < 3) return { ok: false, message: "F.I.Sh ni toʻliq yozing." };

  const db = createAdminClient();
  const { data: candidate } = await db.from("candidates").select("*").eq("id", candidateId).maybeSingle();
  if (!candidate) return { ok: false, message: "Profil topilmadi." };

  // Ism o'zgarsa — havola ham yangi ismdan (eski havola ochilmaydi).
  const slug =
    p.full_name !== candidate.full_name && slugify(p.full_name) !== candidate.slug
      ? await uniqueSlug(db, p.full_name, candidateId)
      : candidate.slug;

  const nullable = (v: string) => v || null;
  const { error } = await db
    .from("candidates")
    .update({
      full_name: p.full_name,
      slug,
      title: nullable(p.title),
      intro: nullable(p.intro),
      about: nullable(p.about),
      birth_date: nullable(p.birth_date),
      birth_place: nullable(p.birth_place),
      activity_field: nullable(p.activity_field),
      direction: nullable(p.direction),
      specialization: nullable(p.specialization),
      years_experience: p.years_experience ? Number(p.years_experience) : null,
      video_url: nullable(p.video_url),
      projects_count: p.projects.length || null,
      portrait_alt: `${p.full_name} portreti`,
    })
    .eq("id", candidateId);
  if (error) return { ok: false, message: "Saqlab boʻlmadi. Qayta urinib koʻring." };

  const deletions = await Promise.all([
    db.from("candidate_education").delete().eq("candidate_id", candidateId),
    db.from("candidate_experience").delete().eq("candidate_id", candidateId),
    db.from("candidate_achievements").delete().eq("candidate_id", candidateId),
    db.from("candidate_projects").delete().eq("candidate_id", candidateId),
    db.from("candidate_social_links").delete().eq("candidate_id", candidateId),
  ]);

  if (deletions.some(result=>result.error)) return {ok:false,message:"Asosiy profil saqlandi, ammo eski boʻlimlarni yangilashda xato yuz berdi. Qayta saqlang."};

  const jobs: PromiseLike<unknown>[] = [];
  if (p.education.length) {
    jobs.push(
      db.from("candidate_education").insert(
        p.education.map((x, i) => ({
          candidate_id: candidateId,
          institution: x.institution,
          degree: x.degree || null,
          start_year: x.start_year ? Number(x.start_year) : null,
          end_year: x.end_year ? Number(x.end_year) : null,
          sort_order: i,
        })),
      ),
    );
  }
  if (p.experience.length) {
    jobs.push(
      db.from("candidate_experience").insert(
        p.experience.map((x, i) => ({
          candidate_id: candidateId,
          year_label: x.year_label || "—",
          title: x.title,
          description: x.description || null,
          sort_order: i,
        })),
      ),
    );
  }
  if (p.achievements.length) {
    jobs.push(
      db.from("candidate_achievements").insert(
        p.achievements.map((x, i) => ({
          candidate_id: candidateId,
          title: x.title,
          year: x.year ? Number(x.year) : null,
          description: x.description || null,
          sort_order: i,
        })),
      ),
    );
  }
  if (p.projects.length) {
    jobs.push(
      db.from("candidate_projects").insert(
        p.projects.map((x, i) => ({
          candidate_id: candidateId,
          title: x.title,
          url: x.url || null,
          description: x.description || null,
          is_active: true,
          sort_order: i,
        })),
      ),
    );
  }
  if (p.socials.length) {
    jobs.push(
      db.from("candidate_social_links").insert(
        p.socials.map((x, i) => ({ candidate_id: candidateId, platform: x.platform, url: x.url, sort_order: i })),
      ),
    );
  }
  const changes = await Promise.all(jobs);
  if (changes.some(result => !!(result as {error?:unknown}).error)) return {ok:false,message:"Profilning ayrim maʼlumotlari saqlandi, ammo boʻlimlarni toʻliq saqlab boʻlmadi. Telegram posti yangilanmadi. Maʼlumotlarni tekshirib qayta saqlang."};

  // Bog'langan anketa ham yangilanadi (post matni va admin paneldagi anketa shu ma'lumotda bo'ladi).
  const { data: anketalar } = await db
    .from("anketalar")
    .select("id, answers, answers_fixed")
    .eq("candidate_id", candidateId);
  for (const row of anketalar ?? []) {
    const merged = mergeIntoAnswers(sanitizeAnswers(row.answers_fixed ?? row.answers), p);
    await db
      .from("anketalar")
      .update({ answers_fixed: merged, full_name: p.full_name, profile_url: profileUrlFor(slug) })
      .eq("id", row.id);
  }

  let message = "Saqlandi. Profilingiz yangilandi.";
  let warning = false;
  let postUrl: string | null = candidate.post_url;
  if (candidate.status === "published" && candidate.portrait_url) {
    try {
      const post = await sendCandidatePost(candidateId, { update: true });
      if (post.ok) {postUrl=post.url;message="Saqlandi: profil va Telegram’dagi eski post rasmi va matni yangilandi.";}
      else {warning=true;message=`Profil saqlandi. ${readablePostError(post.message)} Qayta saqlab urinib koʻring yoki adminga murojaat qiling.`;}
    } catch {
      warning=true;message="Profil saqlandi, ammo Telegram bilan ulanishda xato yuz berdi. Eski post yangilangani tasdiqlanmadi. Qayta saqlab urinib koʻring yoki adminga murojaat qiling.";
    }
  }
  return { ok: true, message, warning, slug, postUrl };
}

/** VIP dizaynni tanlash — faqat VIP profillar uchun. */
export async function saveKabinetTheme(
  candidateId: string,
  theme: unknown,
  accountExpiresAt: string,
): Promise<{ ok: boolean; message: string; slug?: string }> {
  if (!isVipTheme(theme)) return { ok: false, message: "Notoʻgʻri dizayn." };
  const db = createAdminClient();
  const { data: c } = await db.from("candidates").select("id, slug, is_vip").eq("id", candidateId).maybeSingle();
  if (!c) return { ok: false, message: "Profil topilmadi." };
  if (!c.is_vip) return { ok: false, message: "Dizayn tanlash faqat VIP profillar uchun." };
  // vip_until ham qayta yoziladi — sayt dizaynni faqat hisob muddati ichida ko'rsatadi.
  const { error } = await db
    .from("candidates")
    .update({ vip_theme: theme, vip_until: accountExpiresAt })
    .eq("id", c.id);
  if (error) return { ok: false, message: "Saqlab boʻlmadi." };
  return { ok: true, message: "Dizayn saqlandi — profilingiz yangi dizaynda.", slug: c.slug };
}
