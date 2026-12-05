import "server-only";

import { cleanText,isAbsentInfo } from "./ai/text";
import { sanitizeAnswers, studyText } from "./anketa";
import type { Anketa } from "./anketa-server";
import { renderPostImage } from "./post-image";
import { createAdminClient } from "./supabase/admin";
import { escapeHtml, getBotSettings, tg, tgUpload } from "./telegram";

/** Kanal havolasini chat_id ko'rinishiga keltiradi: t.me/abc → @abc, -100… o'zgarmaydi. */
export function normalizeChannel(raw: string): string {
  const v = raw.trim();
  if (!v) return "";
  if (/^-100\d{5,}$/.test(v)) return v;
  const name = v
    .replace(/^https?:\/\/(www\.)?(t\.me|telegram\.me)\//i, "")
    .replace(/^@+/, "")
    .replace(/[/?#].*$/, "");
  return /^[A-Za-z][A-Za-z0-9_]{3,}$/.test(name) ? `@${name}` : "";
}

function postLink(channel: string, messageId: number, username?: string): string {
  if (username) return `https://t.me/${username}/${messageId}`;
  if (channel.startsWith("@")) return `https://t.me/${channel.slice(1)}/${messageId}`;
  return `https://t.me/c/${channel.replace(/^-100/, "")}/${messageId}`;
}

const VISIBLE_LIMIT = 1024; // Telegram rasm osti matni chegarasi

export const visibleLength = (html: string) =>
  html.replace(/<[^>]+>/g, "").replace(/&(amp|lt|gt|quot);/g, "x").length;

const MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];

const wordCount = (t: string) => t.split(/\s+/).filter(Boolean).length;

/** Gap oxiriga nuqta. */
const dot = (t: string) => (/[.!?…]$/.test(t.trim()) ? t.trim() : `${t.trim()}.`);

/** Birinchi harfni kichik qiladi (atoqli ot / qisqartma bo'lmasa). */
function lowerFirst(t: string) {
  const w = t.trim().split(/\s+/)[0] ?? "";
  if (w.length > 1 && w === w.toUpperCase()) return t.trim(); // IT, TATU
  return t.trim().charAt(0).toLowerCase() + t.trim().slice(1);
}

/** O'rin-payt qo'shimchasi: "Samarqand" → "Samarqandda", "universiteti" → "universitetida". */
const locative = (place: string) => {
 const text=place.trim().replace(/[.,;]+$/, "");
 if(/(?:shahrida|tumanida|viloyatida|qishlogʻida)$/i.test(text))return text;
 return text.replace(/shahar(?:i)?$/i,"shahri").replace(/tuman$/i,"tumani").replace(/viloyat$/i,"viloyati")+"da";
};

/** Birinchi shaxsdagi gaplarni ajratish ("men", "-man", "-dim"…). */
const FIRST_PERSON = /(^|\s)(men|mening|meni|menga|mendan)(\s|[,.!?]|$)|[a-zʻʼ]+(ganman|yapman|moqdaman|aman|ayman|dim|man)(\s|[,.!?]|$)/i;

/**
 * Nomzod ma'lumotlaridan uchinchi shaxsdagi rasmiy matn (≈120–130 so'z).
 * Hech qanday {} yoki yorliq yo'q — faqat bog'langan gaplar.
 */
export function buildOfficialText(anketa: Anketa, maxWords = 130): string {
  const a = sanitizeAnswers(anketa.answers_fixed ?? anketa.answers);
  for(const field of ["activity","about","study_place","study_direction"] as const) a[field]=cleanText(a[field]);
  const name = a.full_name || anketa.full_name;


  const s: string[] = [];

  // Tug'ilgan sana va joy
  if (a.birth_date || a.birth_place) {
    const [y, m, d] = a.birth_date.split("-");
    const date = y && m && d ? `${y}-yil ${Number(d)}-${MONTHS[Number(m) - 1] ?? ""}` : "";
    if (date && a.birth_place) s.push(`${name} ${date}da ${locative(a.birth_place)} tugʻilgan.`);
    else if (date) s.push(`${name} ${date}da tugʻilgan.`);
    else s.push(`${name} ${locative(a.birth_place)} tugʻilgan.`);
  }

  // Ta'lim
  if (a.study_place) {
    s.push(studyText(a));
  }

  // Hozirgi faoliyat
  if (a.activity) s.push(`Faoliyati: ${a.activity.replace(/[.]+$/, "")}.`);

  // O'zi haqidagi matndan — uchinchi shaxsdagi gaplar
  const aboutSentences = (a.about.replace(/\s+/g, " ").match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? [])
    .map((x) => x.trim())
    .filter((x) => x.length > 15 && !FIRST_PERSON.test(x));

  // Tajriba
  const exp = a.experience.filter((x) => x.title && !isAbsentInfo(x.title)).slice(0, 3);
  if (exp.length) {
    const list = exp.map((x) => (x.year ? `${x.title} (${x.year})` : x.title));
    s.push(`Tajriba: ${list.join(", ")}.`);
  }

  // Yutuqlar
  const ach = a.achievements.filter((x) => x.title && !isAbsentInfo(x.title)).slice(0, 3);
  if (ach.length) {
    const list = ach.map((x) => (x.year ? `${x.title} (${x.year})` : x.title));
    s.push(
      ach.length === 1
        ? `Yutuq: ${list[0]}.`
        : `Yutuqlar: ${list.join(", ")}.`,
    );
  }

  // Loyihalar
  const proj = a.projects.filter((x) => x.title && !isAbsentInfo(x.title)).slice(0, 3);
  if (proj.length) {
    s.push(
      proj.length === 1
        ? `Loyiha: ${proj[0].title}.`
        : `Loyihalar: ${proj.map((x) => x.title).join(", ")}.`,
    );
  }

  const closing = "";

  // O'zi haqidagi gaplarni faoliyatdan keyin, so'z chegarasigacha qo'shamiz.
  const insertAt = Math.min(s.length, a.activity ? s.findIndex((x) => x.startsWith("Faoliyati:")) + 1 : s.length);
  const base = s.filter(fact=>!/…|\.\.\./.test(fact));
  let text = [...base, closing].join(" ");
  const extra: string[] = [];
  for (const sentence of aboutSentences) {
    const candidate = [...base.slice(0, insertAt), ...extra, dot(sentence), ...base.slice(insertAt), closing].join(" ");
    if (wordCount(candidate) > maxWords) break;
    if (/…|\.\.\./.test(sentence)) continue;
    extra.push(dot(sentence));
    text = candidate;
  }

  // Juda uzun bo'lsa — oxiridagi bo'limlarni qisqartiramiz.
  const all = [...base.slice(0, insertAt), ...extra, ...base.slice(insertAt)];
  while (wordCount([...all, closing].join(" ")) > maxWords && all.length > 0) all.pop();
  text = [...all, closing].join(" ");

  return text;
}

/**
 * Post: F.I.Sh (profil havolasi) → "YoshlarWiki ensiklopediyasi a'zosi" →
 * rasmiy matn → ariza taklifi → Instagram | Telegram.
 */
export function buildCaption(
  anketa: Anketa,
  profileUrl: string,
  links: { instagram?: string | null; telegram?: string | null; apply?: string | null },
  officialText?: string | null,
  manual = false,
): string {
  const a = sanitizeAnswers(anketa.answers_fixed ?? anketa.answers);
  for(const field of ["activity","about","study_place","study_direction"] as const) a[field]=cleanText(a[field]);
  const name = a.full_name || anketa.full_name;
  const e = escapeHtml;

  const head = `<a href="${e(profileUrl)}"><b>${e(name)}</b></a>\n<i>YoshlarWiki ensiklopediyasi aʼzosi</i>`;
  const invite = links.apply
    ? `YOSHLARWIKI.UZ ensiklopediyasiga kirish uchun <a href="${e(links.apply)}">ushbu havolani bosish orqali ariza qoldiring</a>.`
    : "";
  const footer = [
    links.instagram ? `<a href="${e(links.instagram)}">Instagram</a>` : "",
    links.telegram ? `<a href="${e(links.telegram)}">Telegram</a>` : "",
  ]
    .filter(Boolean)
    .join("  |  ");

  const compose = (body: string) => [head, e(body), invite, footer].filter(Boolean).join("\n\n");

  if (manual) {
    const html = compose(officialText ?? "");
    if (visibleLength(html) > VISIBLE_LIMIT) throw new Error("Post matni Telegram’ning 1024 belgilik rasm izohi limitidan oshdi. Matnni qisqartiring.");
    return html;
  }
  for (let words = 130; words >= 0; words -= 5) {
    const html = compose(buildOfficialText(anketa, words));
    if (visibleLength(html) <= VISIBLE_LIMIT) return html;
  }
  throw new Error("Post sarlavhasi va havolalar Telegram limitidan oshdi.");
}

/** Instagram post ostidagi doimiy taklif (havola bosilmaydi — aktualga yo'naltiramiz). */
export const INSTAGRAM_INVITE =
  "YoshlarWiki ensiklopediyasiga qoʻshilmoqchi boʻlsangiz, aktualdagi «Ariza qoldirish» boʻlimiga kirib ariza qoldiring.";

const INSTAGRAM_LIMIT = 2200; // Instagram izoh chegarasi (belgi)

/**
 * Instagram matni — Telegram post matnining o'zi, lekin oddiy matn
 * (Instagramda qalin yozuv va havolalar ishlamaydi): F.I.Sh → "a'zosi" →
 * rasmiy matn → ariza taklifi.
 */
export function buildInstagramCaption(anketa: Anketa, officialText?: string | null): string {
  const a = sanitizeAnswers(anketa.answers_fixed ?? anketa.answers);
  for(const field of ["activity","about","study_place","study_direction"] as const) a[field]=cleanText(a[field]);
  const name = (a.full_name || anketa.full_name).replace(/\s+/g, " ").trim();
  const compose = (body: string) =>
    [`${name}\nYoshlarWiki ensiklopediyasi aʼzosi`, body, INSTAGRAM_INVITE].filter(Boolean).join("\n\n");

  for (let words = 130; words >= 40; words -= 5) {
    const body =
      officialText && wordCount(officialText) <= words ? officialText : buildOfficialText(anketa, words);
    const text = compose(body);
    if (text.length <= INSTAGRAM_LIMIT) return text;
  }
  return compose(buildOfficialText(anketa, 40)).slice(0, INSTAGRAM_LIMIT);
}

/**
 * Ixtiyoriy: ANTHROPIC_API_KEY bo'lsa — 2–3 gaplik rasmiy tavsif yozdiramiz.
 * Bo'lmasa yoki xato bo'lsa — nomzodning o'z tavsifi ishlatiladi.
 */
export async function writeOfficialIntro(anketa: Anketa): Promise<string | null> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return null;
  const a = sanitizeAnswers(anketa.answers_fixed ?? anketa.answers);
  for(const field of ["activity","about","study_place","study_direction"] as const) a[field]=cleanText(a[field]);
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL || "claude-haiku-5-5",
        max_tokens: 900,
        system:
          "Siz ensiklopediya muharririsiz. Berilgan maʼlumotlar asosida oʻzbek tilida (lotin, oʻ/gʻ uchun ʻ belgisi) shaxs haqida 110–125 soʻzlik chiroyli, RASMIY matn yozing: uchinchi shaxsda, bogʻlangan gaplar bilan (roʻyxat, yorliq, emoji, qavslar {} yoʻq), faqat berilgan faktlar, 850 belgidan oshmasin. Oxirida YoshlarWiki jamoasining qisqa tilagi boʻlsin. Faqat matnni qaytaring.",
        messages: [
          {
            role: "user",
            content: JSON.stringify({
              ism: a.full_name,
              faoliyat: a.activity,
              haqida: a.about,
              tugilgan: [a.birth_date, a.birth_place].filter(Boolean).join(", "),
              talim: [a.study_place, a.study_direction].filter(Boolean).join(", "),
              tajriba: a.experience.map((x) => x.title),
              yutuqlar: a.achievements.map((x) => x.title),
              loyihalar: a.projects.map((x) => x.title),
            }),
          },
        ],
      }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { content?: { type: string; text?: string }[] };
    const text = data.content?.find((c) => c.type === "text")?.text?.trim();
    return text && text.length > 40 && !/[{}]/.test(text) ? text : null;
  } catch {
    return null;
  }
}

/** Post havolasidan chat va xabar raqami: t.me/kanal/12 → @kanal, 12; t.me/c/123/12 → -100123, 12. */
function parsePostUrl(url: string | null): { chat: string; messageId: number } | null {
  if (!url) return null;
  const priv = /t\.me\/c\/(\d+)\/(\d+)/.exec(url);
  if (priv) return { chat: `-100${priv[1]}`, messageId: Number(priv[2]) };
  const pub = /t\.me\/([A-Za-z][A-Za-z0-9_]{3,})\/(\d+)/.exec(url);
  if (pub) return { chat: `@${pub[1]}`, messageId: Number(pub[2]) };
  return null;
}

const BUCKET = "portraits";

/** Shablonli post rasmini yasab Storage'ga saqlaydi. Xato bo'lsa — null. */
async function preparePostImage(anketa: Anketa): Promise<{ data: Buffer; url: string } | null> {
  try {
    const data = await renderPostImage(anketa);
    const db = createAdminClient();
    const path = `anketa/${anketa.id}/post-${Date.now().toString(36)}.png`;
    const { error } = await db.storage.from(BUCKET).upload(path, data, { contentType: "image/png", upsert: true });
    if (error) throw error;

    return { data, url: db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl };
  } catch (error) {
    console.error("[post] shablon rasmi yaratilmadi", error);
    return null;
  }
}

export type PostResult = { ok: true; url: string; imageUrl: string | null } | { ok: false; message: string; retryAfter?:number };

/**
 * Kanalga post: shablon rasmi + rasmiy matn.
 * `update: true` bo'lsa — mavjud post (rasm va matn) tahrirlanadi, havola o'zgarmaydi.
 * Tahrirlash xatosi chaqiruvchiga qaytariladi.
 */
export async function postToChannel(
  anketa: Anketa,
  profileUrl: string,
  options: { update?: boolean } = {},
): Promise<PostResult> {
  const settings = await getBotSettings();
  if (!settings?.bot_token || !settings.connected_at) return { ok: false, message: "Bot ulanmagan." };
  const channel = settings.channel ? normalizeChannel(settings.channel) : "";
  if (!channel) return { ok: false, message: "Telegram kanal kiritilmagan." };

  const existing = options.update ? parsePostUrl(anketa.post_url) : null;
  if (options.update && !existing) {
    return { ok: false, message: "Eski Telegram post havolasi topilmadi. Post yangilanmadi." };
  }

  const image = await preparePostImage(anketa);
  const fallbackPhoto = anketa.photo_white_url || anketa.photo_url;
  if (!image) return { ok: false, message: "Post rasmi yaratilmadi yoki saqlanmadi. Eski Telegram posti oʻzgartirilmadi. Qayta urinib koʻring." };

  const { data: savedCaption, error: captionError } = anketa.candidate_id
    ? await createAdminClient().from("site_settings").select("value").eq("key", `telegram_caption_${anketa.candidate_id}`).maybeSingle()
    : { data: null, error: null };
  if (captionError) return { ok: false, message: "Saqlangan post matnini yuklab boʻlmadi." };
  const customText = typeof savedCaption?.value === "string" ? savedCaption.value : null;
  let caption: string;
  try {
    caption = buildCaption(
    anketa,
    profileUrl,
    { instagram: settings.instagram_url, telegram: settings.telegram_url, apply: settings.apply_url },
    customText,
    customText !== null,
  );
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Post matni tayyorlanmadi." };
  }
  const token = settings.bot_token;
  const file = image ? { field: "photo", filename: "post.png", data: image.data, type: "image/png" } : null;

  /* Mavjud postni tahrirlash */
  if (existing) {
    const media = { type: "photo", media: file ? "attach://photo" : fallbackPhoto, caption, parse_mode: "HTML" };
    const params = { chat_id: existing.chat, message_id: existing.messageId, media };
    const edited = file ? await tgUpload(token, "editMessageMedia", params, file) : await tg(token, "editMessageMedia", params);
    if (edited.ok || /not modified/i.test(edited.description ?? "")) {
      return { ok: true, url: anketa.post_url!, imageUrl: image?.url ?? anketa.post_image_url };
    }
    return { ok: false, message: `Eski post yangilanmadi: ${edited.description ?? "Telegram xatosi"}`,retryAfter:edited.parameters?.retry_after };
  }

  /* Yangi post */
  type Sent = { message_id: number; chat: { username?: string } };
  const params = { chat_id: channel, caption, parse_mode: "HTML" };
  const res = file
    ? await tgUpload<Sent>(token, "sendPhoto", params, file)
    : await tg<Sent>(token, "sendPhoto", { ...params, photo: fallbackPhoto });

  if (!res.ok || !res.result) {
    return { ok: false, message: `Kanalga yuborilmadi: ${res.description ?? "xato"} (bot kanalga admin qilinganmi?)`,retryAfter:res.parameters?.retry_after };
  }
  return {
    ok: true,
    url: postLink(channel, res.result.message_id, res.result.chat?.username),
    imageUrl: image?.url ?? null,
  };
}
