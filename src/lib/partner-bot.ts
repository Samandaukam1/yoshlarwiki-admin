import "server-only";

import { AGE_RANGE_LABELS, GENDER_LABELS, STATUS_LABELS, type ApplicationStatus } from "./constants";
import { startOfTodayTashkent } from "./dates";
import { partnerUrlLabel } from "./partner-link";
import { createAdminClient } from "./supabase/admin";
import type { Database } from "./supabase/database.types";
import { escapeHtml, tg } from "./telegram";

/**
 * «Hamkor bot» — hamkor havolalaridan (yoshlarwiki.uz/hamkor/<slug>) kelgan
 * arizalarni Telegram'da ko'rsatadi. Faqat Telegram ID bo'yicha qo'shilgan
 * adminlarga ishlaydi. Admin bitta hamkorga bog'langan bo'lsa — faqat
 * o'sha hamkorning arizalarini ko'radi.
 */

export type PartnerBotSettings = Database["public"]["Tables"]["partner_bot_settings"]["Row"];
export type PartnerBotAdmin = Database["public"]["Tables"]["partner_bot_admins"]["Row"];
export type Partner = Database["public"]["Tables"]["partners"]["Row"];
type PartnerApplication = Pick<
  Database["public"]["Tables"]["partner_applications"]["Row"],
  "id" | "partner_name" | "full_name" | "phone" | "telegram" | "gender" | "age_range" | "promo_code" | "status" | "created_at"
>;

export const PAGE_SIZE = 10;
export type ListKind = "new" | "all";

const FIELDS = "id, partner_name, full_name, phone, telegram, gender, age_range, promo_code, status, created_at";

export async function getPartnerBotSettings(): Promise<PartnerBotSettings | null> {
  const { data } = await createAdminClient().from("partner_bot_settings").select("*").eq("id", 1).maybeSingle();
  return data;
}

function formatWhen(iso: string): string {
  const parts = new Intl.DateTimeFormat("ru-RU", {
    timeZone: "Asia/Tashkent",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("hour")}:${get("minute")} · ${get("day")}.${get("month")}.${get("year")}`;
}

function cleanUsername(value: string): string {
  return value
    .trim()
    .replace(/^https?:\/\/(www\.)?(t\.me|telegram\.me)\//i, "")
    .replace(/[/?#].*$/, "")
    .replace(/^@+/, "");
}

/** Bitta ariza bloki (HTML). */
export function formatPartnerApplication(row: PartnerApplication, n?: number): string {
  const e = escapeHtml;
  const username = cleanUsername(row.telegram);
  return [
    `<b>${n ? `${n}. ` : ""}${e(row.full_name)}</b>`,
    `🤝 Hamkor: ${e(row.partner_name)}`,
    `📞 Telefon: ${e(row.phone)}`,
    `✈️ Telegram: ${row.telegram.startsWith("@") ? `@${e(username)}` : e(row.telegram) || "—"}`,
    `👤 Jins: ${e(GENDER_LABELS[row.gender] ?? row.gender)}`,
    `🎂 Yosh oraligʻi: ${e(AGE_RANGE_LABELS[row.age_range] ?? row.age_range)}`,
    row.promo_code?.trim() ? `🎟 Promo kod: ${e(row.promo_code.trim())}` : null,
    `📌 Holat: ${e(STATUS_LABELS[row.status as ApplicationStatus] ?? row.status)}`,
    `🕒 ${formatWhen(row.created_at)}`,
  ]
    .filter((line) => line !== null)
    .join("\n");
}

/** Ro'yxat sahifasi: matn + ⬅️ 1/3 ➡️ tugmalari. `partnerId` — admin bog'langan hamkor. */
export async function partnerApplicationsPage(
  kind: ListKind,
  page: number,
  partnerId: string | null,
): Promise<{ text: string; keyboard: unknown | null }> {
  const db = createAdminClient();
  let count = db.from("partner_applications").select("id", { count: "exact", head: true });
  if (kind === "new") count = count.eq("status", "yangi");
  if (partnerId) count = count.eq("partner_id", partnerId);
  const total = (await count).count ?? 0;

  const title = kind === "new" ? "🆕 <b>Yangi arizalar</b>" : "📋 <b>Jami arizalar</b>";
  if (!total) {
    return { text: kind === "new" ? "🆕 Yangi arizalar yoʻq ✅" : "📋 Hali arizalar yoʻq.", keyboard: null };
  }

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const current = Math.min(Math.max(1, page), pages);
  const from = (current - 1) * PAGE_SIZE;

  let query = db
    .from("partner_applications")
    .select(FIELDS)
    .order("created_at", { ascending: false })
    .range(from, from + PAGE_SIZE - 1);
  if (kind === "new") query = query.eq("status", "yangi");
  if (partnerId) query = query.eq("partner_id", partnerId);
  const { data: rows } = await query;

  const blocks = (rows ?? []).map((row, i) => formatPartnerApplication(row, from + i + 1));
  let text = [`${title} — ${total} ta`, `Sahifa ${current}/${pages}`, "", blocks.join("\n\n")].join("\n");
  if (text.length > 4000) text = `${text.slice(0, 3990)}…`;

  const keyboard =
    pages > 1
      ? {
          inline_keyboard: [
            [
              { text: "⬅️", callback_data: current > 1 ? `pl:${kind}:${current - 1}` : "noop:first" },
              { text: `${current}/${pages}`, callback_data: "noop:page" },
              { text: "➡️", callback_data: current < pages ? `pl:${kind}:${current + 1}` : "noop:last" },
            ],
          ],
        }
      : null;

  return { text, keyboard };
}

export type PartnerStats = {
  id: string;
  full_name: string;
  slug: string;
  is_active: boolean;
  created_at: string;
  total: number;
  fresh: number;
  today: number;
  week: number;
  converted: number;
};

/** Har bir hamkor bo'yicha statistika (bitta so'rov, hisob JS'da). */
export async function getPartnerStats(partnerId: string | null = null): Promise<PartnerStats[]> {
  const db = createAdminClient();
  let partnersQuery = db.from("partners").select("id, full_name, slug, is_active, created_at").order("created_at", { ascending: false });
  if (partnerId) partnersQuery = partnersQuery.eq("id", partnerId);
  let appsQuery = db.from("partner_applications").select("partner_id, status, created_at").limit(20000);
  if (partnerId) appsQuery = appsQuery.eq("partner_id", partnerId);

  const [{ data: partners }, { data: apps }] = await Promise.all([partnersQuery, appsQuery]);
  const today = startOfTodayTashkent();
  const week = new Date(Date.now() - 7 * 86_400_000).toISOString();

  return (partners ?? []).map((p) => {
    const own = (apps ?? []).filter((a) => a.partner_id === p.id);
    return {
      ...p,
      total: own.length,
      fresh: own.filter((a) => a.status === "yangi").length,
      today: own.filter((a) => a.created_at >= today).length,
      week: own.filter((a) => a.created_at >= week).length,
      converted: own.filter((a) => a.status === "nomzodga_aylantirildi" || a.status === "tasdiqlandi").length,
    };
  });
}

/** Botdagi «📊 Statistika» matni. */
export async function partnerStatsText(partnerId: string | null): Promise<string> {
  const stats = await getPartnerStats(partnerId);
  if (!stats.length) return "📊 Hali hamkor qoʻshilmagan.";

  const sum = (key: "total" | "fresh" | "today" | "week") => stats.reduce((acc, s) => acc + s[key], 0);
  const lines = [
    "📊 <b>Statistika</b>",
    "",
    `📋 Jami arizalar: <b>${sum("total")}</b>`,
    `🆕 Yangi: <b>${sum("fresh")}</b>`,
    `📅 Bugun: <b>${sum("today")}</b>`,
    `🗓 Soʻnggi 7 kun: <b>${sum("week")}</b>`,
  ];

  if (!partnerId || stats.length > 1) {
    lines.push("", "🤝 <b>Hamkorlar boʻyicha</b>");
    const sorted = [...stats].sort((a, b) => b.total - a.total);
    sorted.forEach((s, i) => {
      lines.push(
        `${i + 1}. <b>${escapeHtml(s.full_name)}</b>${s.is_active ? "" : " (oʻchirilgan)"} — ${s.total} ta` +
          (s.fresh ? ` · 🆕 ${s.fresh}` : "") +
          (s.today ? ` · bugun ${s.today}` : ""),
      );
    });
  } else {
    lines.push("", `🔗 ${escapeHtml(partnerUrlLabel(stats[0].slug))}`);
  }

  const text = lines.join("\n");
  return text.length > 4000 ? `${text.slice(0, 3990)}…` : text;
}

/** Yangi ariza kelganda bot adminlariga xabar (barchaga yoki o'sha hamkorga bog'langanlarga). */
export async function notifyPartnerBot(applicationId: string): Promise<void> {
  const settings = await getPartnerBotSettings().catch(() => null);
  if (!settings?.bot_token || !settings.connected_at) return;

  const db = createAdminClient();
  const { data: row } = await db
    .from("partner_applications")
    .select(`${FIELDS}, partner_id`)
    .eq("id", applicationId)
    .maybeSingle();
  if (!row) return;

  const { data: admins } = await db
    .from("partner_bot_admins")
    .select("chat_id, partner_id")
    .eq("is_active", true)
    .not("chat_id", "is", null);

  const text = `🔔 <b>Yangi ariza!</b>\n\n${formatPartnerApplication(row)}`;
  for (const admin of admins ?? []) {
    if (admin.partner_id && admin.partner_id !== row.partner_id) continue;
    await tg(settings.bot_token, "sendMessage", {
      chat_id: admin.chat_id,
      text,
      parse_mode: "HTML",
      link_preview_options: { is_disabled: true },
    });
  }
}
