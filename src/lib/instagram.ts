import "server-only";

import { anketaForCandidate } from "./candidate-post";
import { buildInstagramCaption, writeOfficialIntro } from "./channel-post";
import { renderPostImage } from "./post-image";
import { createAdminClient } from "./supabase/admin";

/**
 * Instagram (Meta Graph API, "Instagram API with Facebook Login").
 *
 * Ulash: admin "Instagram'ni ulash" tugmasini bosadi → Facebook/Instagram
 * login oynasida kiradi va ruxsat beradi → token bazaga saqlanadi.
 * Sahifa (Page) tokeni uzoq muddatli foydalanuvchi tokenidan olinadi va
 * muddatsiz bo'ladi — parol o'zgarsa yoki ruxsat olib tashlansa uziladi,
 * shunda panel "qayta ulang" deb ogohlantiradi.
 *
 * Meta App ID va App Secret admin panelning Instagram bo'limida kiritiladi
 * (bazada saqlanadi, faqat server o'qiydi). Ixtiyoriy: Vercel env
 * META_APP_ID / META_APP_SECRET ham ishlaydi (panelda kiritilmagan bo'lsa).
 */

export const GRAPH_VERSION = "v25.0";
const GRAPH = `https://graph.facebook.com/${GRAPH_VERSION}`;

/** Post qo'yish va collab uchun kerakli ruxsatlar. */
export const INSTAGRAM_SCOPES = [
  "instagram_basic",
  "instagram_content_publish",
  "pages_show_list",
  "pages_read_engagement",
  "business_management",
];

const BUCKET = "portraits";

type Settings = {
  app_id: string | null;
  app_secret: string | null;
  ig_user_id: string | null;
  username: string | null;
  page_id: string | null;
  page_name: string | null;
  access_token: string | null;
  user_token_expires_at: string | null;
  connected_at: string | null;
  last_error: string | null;
  last_checked_at: string | null;
};

/** Meta ilova kalitlari: avval paneldagi, bo'lmasa Vercel env. */
export async function getMetaApp(): Promise<{ appId: string; appSecret: string } | null> {
  const s = await loadSettings();
  const appId = s?.app_id?.trim() || process.env.META_APP_ID || "";
  const appSecret = s?.app_secret?.trim() || process.env.META_APP_SECRET || "";
  return appId && appSecret ? { appId, appSecret } : null;
}

/** Paneldan App ID / App Secret saqlash. Secret bo'sh qoldirilsa — eskisi qoladi. */
export async function saveMetaApp(appId: string, appSecret: string): Promise<{ ok: boolean; message: string }> {
  const id = appId.trim();
  const secret = appSecret.trim();
  if (!/^\d{5,25}$/.test(id)) return { ok: false, message: "App ID faqat raqamlardan iborat boʻladi (masalan 1234567890123456)." };
  const current = await loadSettings();
  if (!secret && !current?.app_secret) return { ok: false, message: "App Secret'ni kiriting." };
  if (secret && !/^[a-f0-9]{32}$/i.test(secret)) {
    return { ok: false, message: "App Secret 32 belgili harf-raqamdan iborat boʻladi. Toʻliq nusxalanganini tekshiring." };
  }

  // Kalitlar to'g'riligini Meta'da tekshiramiz (app access token olinadi).
  const finalSecret = secret || current!.app_secret!;
  try {
    await graph("/oauth/access_token", {
      client_id: id,
      client_secret: finalSecret,
      grant_type: "client_credentials",
    });
  } catch {
    return { ok: false, message: "Meta bu App ID / App Secret'ni qabul qilmadi. Qayta nusxalab koʻring." };
  }

  // Ilova almashsa — eski ulanish bekor bo'ladi (token boshqa ilovaga tegishli).
  const changed = current?.app_id && current.app_id !== id;
  await saveSettings({
    app_id: id,
    app_secret: finalSecret,
    ...(changed
      ? { ig_user_id: null, username: null, page_id: null, page_name: null, access_token: null, connected_at: null, last_error: null }
      : {}),
  });
  return { ok: true, message: "Meta ilova saqlandi. Endi «Instagram'ni ulash» tugmasini bosing." };
}

/* ------------------------------------------------------------------ */
/* Graph API yordamchisi                                              */
/* ------------------------------------------------------------------ */

type GraphError = { message?: string; code?: number; error_subcode?: number; error_user_msg?: string };

class GraphFailure extends Error {
  constructor(
    message: string,
    readonly code?: number,
  ) {
    super(message);
  }
}

async function graph<T>(
  path: string,
  params: Record<string, string>,
  method: "GET" | "POST" = "GET",
): Promise<T> {
  const url = new URL(path.startsWith("http") ? path : `${GRAPH}${path}`);
  const init: RequestInit = { method, signal: AbortSignal.timeout(30_000) };
  if (method === "GET") for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  else init.body = new URLSearchParams(params);

  const res = await fetch(url, init);
  const data = (await res.json().catch(() => ({}))) as T & { error?: GraphError };
  if (!res.ok || data.error) {
    const e = data.error ?? {};
    throw new GraphFailure(e.error_user_msg || e.message || `Instagram javob bermadi (${res.status}).`, e.code);
  }
  return data;
}

/** Token yaroqsiz (190) yoki ruxsat olib tashlangan (10, 200) — qayta ulash kerak. */
function isAuthError(error: unknown) {
  return error instanceof GraphFailure && [190, 10, 200].includes(error.code ?? 0);
}

/* ------------------------------------------------------------------ */
/* Sozlamalar                                                         */
/* ------------------------------------------------------------------ */

async function loadSettings(): Promise<Settings | null> {
  const { data } = await createAdminClient()
    .from("instagram_settings")
    .select("*")
    .eq("id", 1)
    .maybeSingle()
    .then((r) => r, () => ({ data: null }));
  return data;
}

async function saveSettings(patch: Partial<Settings>) {
  await createAdminClient()
    .from("instagram_settings")
    .upsert({ id: 1, ...patch, updated_at: new Date().toISOString() });
}

export type InstagramStatus = {
  configured: boolean;
  appId: string | null;
  appFromEnv: boolean;
  appSecretSaved: boolean;
  connected: boolean;
  username: string | null;
  pageName: string | null;
  connectedAt: string | null;
  lastError: string | null;
  tableMissing: boolean;
};

export async function getInstagramStatus(): Promise<InstagramStatus> {
  const { data, error } = await createAdminClient()
    .from("instagram_settings")
    .select("*")
    .eq("id", 1)
    .maybeSingle()
    .then((r) => r, (e: unknown) => ({ data: null, error: e }));
  const s = data as Settings | null;
  const panelApp = !!(s?.app_id && s.app_secret);
  const envApp = !!(process.env.META_APP_ID && process.env.META_APP_SECRET);
  return {
    configured: panelApp || envApp,
    appId: s?.app_id || (envApp ? process.env.META_APP_ID! : null),
    appFromEnv: !panelApp && envApp,
    appSecretSaved: !!s?.app_secret,
    connected: !!(s?.access_token && s.ig_user_id && s.connected_at && !s.last_error),
    username: s?.username ?? null,
    pageName: s?.page_name ?? null,
    connectedAt: s?.connected_at ?? null,
    lastError: s?.last_error ?? null,
    tableMissing: !!error,
  };
}

/* ------------------------------------------------------------------ */
/* Ulash (OAuth)                                                      */
/* ------------------------------------------------------------------ */

export function buildAuthUrl(appId: string, redirectUri: string, state: string): string {
  const url = new URL(`https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth`);
  url.searchParams.set("client_id", appId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("state", state);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", INSTAGRAM_SCOPES.join(","));
  return url.toString();
}

/**
 * Login'dan qaytgan `code` → uzoq muddatli token → Instagram biznes akkaunti
 * bog'langan Facebook sahifa topiladi va saqlanadi.
 */
export async function connectWithCode(code: string, redirectUri: string): Promise<{ ok: boolean; message: string }> {
  const app = await getMetaApp();
  if (!app) return { ok: false, message: "Avval Meta App ID va App Secret'ni kiriting." };
  const { appId, appSecret } = app;
  try {
    const short = await graph<{ access_token: string }>("/oauth/access_token", {
      client_id: appId,
      client_secret: appSecret,
      redirect_uri: redirectUri,
      code,
    });
    const long = await graph<{ access_token: string; expires_in?: number }>("/oauth/access_token", {
      grant_type: "fb_exchange_token",
      client_id: appId,
      client_secret: appSecret,
      fb_exchange_token: short.access_token,
    });

    type Page = {
      id: string;
      name: string;
      access_token: string;
      instagram_business_account?: { id: string; username?: string };
    };
    const pages = await graph<{ data: Page[] }>("/me/accounts", {
      access_token: long.access_token,
      fields: "id,name,access_token,instagram_business_account{id,username}",
      limit: "100",
    });
    const page = pages.data.find((p) => p.instagram_business_account?.id);
    if (!page?.instagram_business_account) {
      return {
        ok: false,
        message:
          "Instagram biznes akkaunt topilmadi. Instagram akkaunt Business/Creator boʻlishi va Facebook sahifaga bogʻlangan boʻlishi kerak, login paytida esa oʻsha sahifani belgilang.",
      };
    }

    await saveSettings({
      ig_user_id: page.instagram_business_account.id,
      username: page.instagram_business_account.username ?? null,
      page_id: page.id,
      page_name: page.name,
      // Uzoq muddatli foydalanuvchi tokenidan olingan sahifa tokeni muddatsiz bo'ladi.
      access_token: page.access_token,
      user_token_expires_at: long.expires_in
        ? new Date(Date.now() + long.expires_in * 1000).toISOString()
        : null,
      connected_at: new Date().toISOString(),
      last_error: null,
      last_checked_at: new Date().toISOString(),
    });
    return { ok: true, message: `Instagram ulandi: @${page.instagram_business_account.username ?? "akkaunt"}` };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Ulab boʻlmadi." };
  }
}

export async function disconnectInstagram() {
  await saveSettings({
    ig_user_id: null,
    username: null,
    page_id: null,
    page_name: null,
    access_token: null,
    user_token_expires_at: null,
    connected_at: null,
    last_error: null,
  });
}

/**
 * Ulanish hali ishlayaptimi — Instagram bo'limi ochilganda tekshiriladi
 * (ko'pi bilan 10 daqiqada bir marta). Uzilgan bo'lsa ogohlantirish yoziladi.
 */
export async function checkInstagramHealth(): Promise<void> {
  const s = await loadSettings();
  if (!s?.access_token || !s.ig_user_id || !s.connected_at) return;
  if (s.last_checked_at && Date.now() - new Date(s.last_checked_at).getTime() < 10 * 60_000) return;
  try {
    const me = await graph<{ username?: string }>(`/${s.ig_user_id}`, {
      fields: "username",
      access_token: s.access_token,
    });
    await saveSettings({ username: me.username ?? s.username, last_error: null, last_checked_at: new Date().toISOString() });
  } catch (error) {
    if (isAuthError(error)) {
      await saveSettings({
        last_error: "Instagram uzildi (parol oʻzgargan yoki ruxsat olib tashlangan). Qayta ulang.",
        last_checked_at: new Date().toISOString(),
      });
    }
  }
}

/** 24 soatlik limit: nechta post qo'yilgan / jami. */
export async function getPublishingQuota(): Promise<{ used: number; total: number } | null> {
  const s = await loadSettings();
  if (!s?.access_token || !s.ig_user_id) return null;
  try {
    const res = await graph<{ data: { quota_usage?: number; config?: { quota_total?: number } }[] }>(
      `/${s.ig_user_id}/content_publishing_limit`,
      { fields: "quota_usage,config", access_token: s.access_token },
    );
    const row = res.data?.[0];
    return { used: row?.quota_usage ?? 0, total: row?.config?.quota_total ?? 100 };
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Post (Collab)                                                      */
/* ------------------------------------------------------------------ */

/** "@nik", "instagram.com/nik/" → "nik". Noto'g'ri bo'lsa — null. */
export function cleanInstagramNick(raw: string): string | null {
  const nick = raw
    .trim()
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, "")
    .replace(/[/?#].*$/, "")
    .replace(/^@+/, "")
    .toLowerCase();
  if (!nick) return "";
  return /^[a-z0-9._]{1,30}$/.test(nick) ? nick : null;
}

/** PNG → JPEG (Instagram faqat JPEG qabul qiladi), 1080×1080. */
async function toJpeg(png: Buffer): Promise<Buffer> {
  try {
    const sharp = (await import("sharp")).default;
    return await sharp(png).resize(1080, 1080, { fit: "cover" }).flatten({ background: "#ffffff" }).jpeg({ quality: 90 }).toBuffer();
  } catch (error) {
    console.error("[instagram] JPEG yasalmadi", error);
    throw new Error("Rasmni JPEG ga oʻgirib boʻlmadi (sharp paketi oʻrnatilmagan).");
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type InstagramPostResult =
  | { ok: true; url: string | null; collab: string | null; message: string }
  | { ok: false; message: string };

/**
 * Nomzod postini Instagramga joylaydi: rasm — Telegram postdagi shablon rasmi,
 * matn — Telegram post matni (oddiy matn) + ariza taklifi.
 * `nick` bo'sh bo'lsa — collabsiz, faqat o'z sahifamizga.
 */
export async function publishCandidateToInstagram(candidateId: string, rawNick: string): Promise<InstagramPostResult> {
  const nick = cleanInstagramNick(rawNick);
  if (nick === null) return { ok: false, message: "Instagram nik notoʻgʻri. Masalan: aziz_karimov" };

  const s = await loadSettings();
  if (!s?.access_token || !s.ig_user_id || !s.connected_at) {
    return { ok: false, message: "Instagram ulanmagan. Instagram boʻlimida akkauntni ulang." };
  }
  if (s.last_error) return { ok: false, message: s.last_error };
  if (nick && s.username && nick === s.username.toLowerCase()) {
    return { ok: false, message: "Oʻz akkauntingizni collab qilib boʻlmaydi — nomzodning nikini yozing." };
  }

  const db = createAdminClient();
  const found = await anketaForCandidate(db, candidateId);
  if ("error" in found) return { ok: false, message: found.error ?? "Xato." };
  const { anketa } = found;

  // 1) Rasm: Telegramdagi shablon rasmi → JPEG → ochiq URL.
  let path: string;
  let imageUrl: string;
  try {
    const jpeg = await toJpeg(await renderPostImage(anketa));
    path = `instagram/${candidateId}/${Date.now().toString(36)}.jpg`;
    const { error } = await db.storage.from(BUCKET).upload(path, jpeg, { contentType: "image/jpeg", upsert: true });
    if (error) throw error;
    imageUrl = db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Rasm tayyorlanmadi." };
  }

  // 2) Matn: Telegram post matni (oddiy matn) + ariza taklifi.
  const caption = buildInstagramCaption(anketa, await writeOfficialIntro(anketa));

  try {
    // 3) Konteyner → tayyor bo'lishini kutish → joylash.
    const params: Record<string, string> = {
      image_url: imageUrl,
      caption,
      access_token: s.access_token,
    };
    if (nick) params.collaborators = JSON.stringify([nick]);
    const container = await graph<{ id: string }>(`/${s.ig_user_id}/media`, params, "POST");

    for (let i = 0; i < 10; i++) {
      const st = await graph<{ status_code?: string }>(`/${container.id}`, {
        fields: "status_code",
        access_token: s.access_token,
      });
      if (st.status_code === "FINISHED") break;
      if (st.status_code === "ERROR" || st.status_code === "EXPIRED") {
        throw new Error("Instagram rasmni qabul qilmadi.");
      }
      await sleep(2000);
    }

    const published = await graph<{ id: string }>(
      `/${s.ig_user_id}/media_publish`,
      { creation_id: container.id, access_token: s.access_token },
      "POST",
    );
    const media = await graph<{ permalink?: string }>(`/${published.id}`, {
      fields: "permalink",
      access_token: s.access_token,
    }).catch(() => ({ permalink: undefined }));

    const url = media.permalink ?? null;
    await db
      .from("candidates")
      .update({ instagram_post_url: url, instagram_posted_at: new Date().toISOString(), instagram_collab: nick || null })
      .eq("id", candidateId);

    return {
      ok: true,
      url,
      collab: nick || null,
      message: nick
        ? `Instagramga joylandi. @${nick} ga collab taklifi ketdi — u qabul qilsa, post uning sahifasida ham chiqadi.`
        : "Instagramga joylandi (collabsiz).",
    };
  } catch (error) {
    if (isAuthError(error)) {
      await saveSettings({ last_error: "Instagram uzildi. Instagram boʻlimida qayta ulang." });
      return { ok: false, message: "Instagram uzildi. Instagram boʻlimida qayta ulang." };
    }
    const msg = error instanceof Error ? error.message : "Instagramga joylab boʻlmadi.";
    return {
      ok: false,
      message: /collaborat|user.*not.*found|invalid user/i.test(msg)
        ? `Collab qoʻshilmadi: @${nick} topilmadi yoki uni taklif qilib boʻlmaydi. Nikni tekshiring yoki boʻsh qoldiring.`
        : msg,
    };
  } finally {
    // Instagram rasmni o'z serveriga olib bo'lgan — vaqtinchalik faylni o'chiramiz.
    await db.storage.from(BUCKET).remove([path]).catch(() => undefined);
  }
}
