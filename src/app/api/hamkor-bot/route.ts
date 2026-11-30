import type { NextRequest } from "next/server";

import {
  getPartnerBotSettings,
  partnerApplicationsPage,
  partnerStatsText,
  type ListKind,
  type PartnerBotAdmin,
} from "@/lib/partner-bot";
import { createAdminClient } from "@/lib/supabase/admin";
import { escapeHtml, tg } from "@/lib/telegram";

export const dynamic = "force-dynamic";

/* Telegram turlari (faqat kerakli maydonlar) */
type TgUser = { id: number; username?: string };
type TgMessage = { message_id: number; chat: { id: number; type: string }; from?: TgUser; text?: string };
type TgCallback = { id: string; from: TgUser; data?: string; message?: TgMessage };
type TgUpdate = { message?: TgMessage; callback_query?: TgCallback };

const BTN_NEW = "🆕 Yangi arizalar";
const BTN_ALL = "📋 Jami arizalar";
const BTN_STATS = "📊 Statistika";

const MENU = {
  keyboard: [[{ text: BTN_NEW }, { text: BTN_ALL }], [{ text: BTN_STATS }]],
  resize_keyboard: true,
  is_persistent: true,
};

/* ------------------------------------------------------------------ */
/* Webhook                                                            */
/* ------------------------------------------------------------------ */

export async function POST(request: NextRequest) {
  const settings = await getPartnerBotSettings().catch(() => null);
  if (!settings?.bot_token || !settings.webhook_secret || !settings.connected_at) {
    return Response.json({ ok: true });
  }

  if (request.headers.get("x-telegram-bot-api-secret-token") !== settings.webhook_secret) {
    return new Response("forbidden", { status: 401 });
  }

  let update: TgUpdate;
  try {
    update = (await request.json()) as TgUpdate;
  } catch {
    return Response.json({ ok: true });
  }

  try {
    await handleUpdate(settings.bot_token, update);
  } catch (error) {
    console.error("[hamkor-bot] update xatosi", error);
  }

  // Telegram qayta yubormasligi uchun har doim 200.
  return Response.json({ ok: true });
}

/* ------------------------------------------------------------------ */
/* Yordamchilar                                                       */
/* ------------------------------------------------------------------ */

function send(token: string, chatId: number, text: string, extra: Record<string, unknown> = {}) {
  return tg(token, "sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
    ...extra,
  });
}

/** Admin faqat Telegram ID bo'yicha taniladi. */
async function findAdmin(user: TgUser): Promise<PartnerBotAdmin | null> {
  const { data } = await createAdminClient()
    .from("partner_bot_admins")
    .select("*")
    .eq("telegram_id", user.id)
    .maybeSingle();
  return data;
}

async function sendList(token: string, chatId: number, kind: ListKind, partnerId: string | null) {
  const { text, keyboard } = await partnerApplicationsPage(kind, 1, partnerId);
  await send(token, chatId, text, keyboard ? { reply_markup: keyboard } : {});
}

/* ------------------------------------------------------------------ */
/* Asosiy mantiq                                                      */
/* ------------------------------------------------------------------ */

async function handleUpdate(token: string, update: TgUpdate) {
  const from = update.message?.from ?? update.callback_query?.from;
  const chatId = update.message?.chat.id ?? update.callback_query?.message?.chat.id;
  if (!from || !chatId) return;

  const chatType = update.message?.chat.type ?? update.callback_query?.message?.chat.type;
  if (chatType && chatType !== "private") return;

  const admin = await findAdmin(from);

  if (!admin || !admin.is_active) {
    if (update.callback_query) {
      await tg(token, "answerCallbackQuery", { callback_query_id: update.callback_query.id, text: "Ruxsat yoʻq" });
    } else {
      await send(token, chatId, `⛔ Ruxsat yoʻq.\nTelegram ID: <code>${from.id}</code>`, {
        reply_markup: { remove_keyboard: true },
      });
    }
    return;
  }

  await createAdminClient()
    .from("partner_bot_admins")
    .update({
      chat_id: chatId,
      last_seen_at: new Date().toISOString(),
      telegram_username: from.username ? from.username.toLowerCase() : admin.telegram_username,
    })
    .eq("id", admin.id);

  const scope = admin.partner_id;

  if (update.callback_query) {
    await handleCallback(token, update.callback_query, chatId, scope);
    return;
  }

  const text = (update.message?.text ?? "").trim();

  if (text === "/start" || text === "/menu") {
    let who = "barcha hamkorlar";
    if (scope) {
      const { data: p } = await createAdminClient().from("partners").select("full_name").eq("id", scope).maybeSingle();
      who = p?.full_name ? `«${p.full_name}» hamkori` : "sizning hamkoringiz";
    }
    await send(
      token,
      chatId,
      `Assalomu alaykum, <b>${escapeHtml(admin.full_name)}</b>! 👋\nBu yerda ${escapeHtml(who)} havolasidan kelgan arizalar koʻrinadi.\nYangi ariza tushsa, darhol xabar beraman.`,
      { reply_markup: MENU },
    );
    return;
  }

  if (text === BTN_NEW || text === "/yangi") return void (await sendList(token, chatId, "new", scope));
  if (text === BTN_ALL || text === "/jami") return void (await sendList(token, chatId, "all", scope));
  if (text === BTN_STATS || text === "/statistika") {
    await send(token, chatId, await partnerStatsText(scope), { reply_markup: MENU });
    return;
  }

  await send(token, chatId, "Quyidagi menyudan tanlang 👇", { reply_markup: MENU });
}

async function handleCallback(token: string, cb: TgCallback, chatId: number, scope: string | null) {
  const data = cb.data ?? "";
  const answer = (text?: string) =>
    tg(token, "answerCallbackQuery", { callback_query_id: cb.id, ...(text ? { text } : {}) });

  /* Sahifalash: pl:<new|all>:<page> */
  const list = /^pl:(new|all):(\d{1,4})$/.exec(data);
  if (list && cb.message) {
    const { text, keyboard } = await partnerApplicationsPage(list[1] as ListKind, Number(list[2]), scope);
    await tg(token, "editMessageText", {
      chat_id: chatId,
      message_id: cb.message.message_id,
      text,
      parse_mode: "HTML",
      link_preview_options: { is_disabled: true },
      ...(keyboard ? { reply_markup: keyboard } : {}),
    });
    await answer();
    return;
  }

  if (data === "noop:first") return void (await answer("Bu birinchi sahifa"));
  if (data === "noop:last") return void (await answer("Bu oxirgi sahifa"));
  await answer();
}
