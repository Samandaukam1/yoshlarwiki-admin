import {
  ArrowLeft,
  ArrowRight,
  TrendingUp,
  CircleCheck,
  Handshake,
  Inbox,
  ListChecks,
  Power,
  ShieldCheck,
  Trash2,
  UsersRound,
} from "lucide-react";

import { deletePartnerBotAdmin, disconnectPartnerBot, togglePartnerBotAdmin } from "./actions";
import { PartnerBotAdminForm, PartnerBotConnectForm } from "./forms";
import { Badge, btn, Card, CardTitle, formatDateTime, StatCard } from "@/components/ui";
import type { PartnerBotAdmin, PartnerBotSettings } from "@/lib/partner-bot";

export type PartnerBotViewProps = {
  writable: boolean;
  settings: PartnerBotSettings | null;
  admins: PartnerBotAdmin[];
  partners: { id: string; full_name: string }[];
  newCount: number;
  totalCount: number;
};

export function PartnerBotView({ writable, settings, admins, partners, newCount, totalCount }: PartnerBotViewProps) {
  const connected = !!settings?.connected_at && !!settings.bot_token;
  const partnerName = new Map(partners.map((p) => [p.id, p.full_name]));

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <p className="min-w-0 flex-1 text-[13.5px] text-ink-2">
          Hamkor havolalaridan kelgan arizalarni Telegram’da koʻrish uchun alohida bot.
        </p>
        {connected ? (
          <Badge tone="success">
            <CircleCheck className="mr-1.5 size-3.5" /> @{settings?.bot_username} ulangan
          </Badge>
        ) : (
          <Badge tone="warning">Bot ulanmagan</Badge>
        )}
      </div>

      {!settings ? (
        <p className="mt-6 rounded-[10px] bg-danger-soft px-4 py-3 text-[13px] text-danger">
          Maʼlumotlar bazasida hamkor jadvallari topilmadi. <code>supabase/yoshlarwiki 2.0.sql</code> faylini Supabase
          SQL Editor’da qayta ishga tushiring.
        </p>
      ) : null}

      <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard icon={Inbox} label="Yangi arizalar" value={newCount} href="/hamkorlar/arizalar?status=yangi" />
        <StatCard icon={ListChecks} label="Jami arizalar" value={totalCount} href="/hamkorlar/arizalar" />
        <StatCard icon={Handshake} label="Hamkorlar" value={partners.length} href="/hamkorlar/royxat" />
        <StatCard icon={UsersRound} label="Bot adminlari" value={admins.filter((a) => a.is_active).length} />
      </div>

      <Card className="mt-6">
        <CardTitle>Botda nima bor</CardTitle>
        <ul className="grid gap-2.5 text-[13.5px] leading-relaxed text-ink-2">
          <li className="flex gap-2.5">
            <Inbox className="mt-0.5 size-[18px] shrink-0 text-accent-text" strokeWidth={1.8} />
            <span>
              <b className="text-ink">Yangi arizalar</b> va <b className="text-ink">Jami arizalar</b> — F.I.Sh, qaysi
              hamkordan kelgani, telefon, Telegram, jins, yosh, holat va vaqt. 10 tadan,{" "}
              <ArrowLeft className="inline size-[1.05em] -mt-0.5 align-middle" />{" "}
              <ArrowRight className="inline size-[1.05em] -mt-0.5 align-middle" /> bilan varaqlanadi.
            </span>
          </li>
          <li className="flex gap-2.5">
            <TrendingUp className="mt-0.5 size-[18px] shrink-0 text-accent-text" strokeWidth={1.8} />
            <span>
              <b className="text-ink">Statistika</b> — jami, yangi, bugungi va 7 kunlik arizalar hamda har bir hamkor
              boʻyicha reyting.
            </span>
          </li>
          <li className="flex gap-2.5">
            <ShieldCheck className="mt-0.5 size-[18px] shrink-0 text-accent-text" strokeWidth={1.8} />
            <span>
              Yangi ariza tushishi bilan adminlarga <b className="text-ink">bildirishnoma</b> keladi. Admin bitta hamkorga
              bogʻlangan boʻlsa — faqat oʻsha hamkorning arizalarini koʻradi.
            </span>
          </li>
        </ul>
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardTitle
            action={
              connected && writable ? (
                <form action={disconnectPartnerBot}>
                  <button type="submit" className={btn("danger", "sm")}>
                    <Power className="size-4" /> Uzish
                  </button>
                </form>
              ) : null
            }
          >
            Botni ulash
          </CardTitle>

          {connected ? (
            <div className="mb-5 grid gap-1.5 rounded-[10px] bg-surface-2 p-4 text-[13px] text-ink-2">
              <p>
                Bot:{" "}
                <a
                  href={`https://t.me/${settings?.bot_username}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-accent-text"
                >
                  @{settings?.bot_username}
                </a>
              </p>
              <p className="[overflow-wrap:anywhere]">Webhook: {settings?.webhook_url}</p>
              <p>Ulangan: {formatDateTime(settings?.connected_at ?? null)}</p>
            </div>
          ) : null}

          <PartnerBotConnectForm connected={connected} username={settings?.bot_username ?? null} disabled={!writable || !settings} />
          <p className="mt-4 text-[12.5px] leading-relaxed text-ink-3">
            Anketa va ariza botlaridan boshqa bot boʻlishi kerak: @BotFather → /newbot orqali yangi bot yarating.
          </p>
        </Card>

        <Card>
          <CardTitle>Kimlar boshqaradi</CardTitle>
          <p className="-mt-2 mb-4 flex gap-2 text-[13px] leading-relaxed text-ink-2">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-accent-text" />
            <span>
              Bot faqat shu Telegram ID’larga ishlaydi. ID’ni bilmasangiz — odam botga <b>/start</b> yozsin, bot unga
              ID’sini koʻrsatadi.
            </span>
          </p>

          <PartnerBotAdminForm partners={partners} disabled={!writable || !settings} />

          <ul className="mt-5 divide-y divide-line rounded-card border border-line">
            {admins.length === 0 ? (
              <li className="flex items-center gap-3 p-4 text-[13px] text-ink-3">
                <UsersRound className="size-4" /> Hali admin qoʻshilmagan.
              </li>
            ) : null}
            {admins.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3 p-3.5">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-soft text-[13px] font-bold text-accent-soft-fg">
                  {a.full_name.slice(0, 1).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-semibold text-ink">{a.full_name}</span>
                  <span className="block truncate text-[12px] text-ink-3">
                    ID {a.telegram_id}
                    {a.telegram_username ? ` · @${a.telegram_username}` : ""}
                    {" · "}
                    {a.chat_id ? `faol: ${formatDateTime(a.last_seen_at)}` : "hali /start bosmagan"}
                  </span>
                  <span className="mt-1 inline-flex items-center gap-1 text-[11.5px] font-medium text-accent-text">
                    <Handshake className="size-3.5" strokeWidth={1.9} />
                    {a.partner_id ? partnerName.get(a.partner_id) ?? "Hamkor" : "Barcha hamkorlar"}
                  </span>
                </span>
                {!a.is_active ? <Badge tone="neutral">Toʻxtatilgan</Badge> : null}
                {writable ? (
                  <span className="flex gap-1.5">
                    <form action={togglePartnerBotAdmin}>
                      <input type="hidden" name="id" value={a.id} />
                      <input type="hidden" name="active" value={a.is_active ? "0" : "1"} />
                      <button type="submit" className={btn("ghost", "sm")}>
                        {a.is_active ? "Toʻxtatish" : "Yoqish"}
                      </button>
                    </form>
                    <form action={deletePartnerBotAdmin}>
                      <input type="hidden" name="id" value={a.id} />
                      <button type="submit" className={btn("danger", "sm", "px-2.5")} aria-label="Oʻchirish">
                        <Trash2 className="size-4" />
                      </button>
                    </form>
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
