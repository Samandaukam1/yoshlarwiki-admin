import Link from "next/link";
import { CalendarDays, Handshake, Inbox, ListChecks, Power, Sparkles } from "lucide-react";

import { togglePartner } from "./actions";
import { AddPartnerForm, DeletePartnerButton, PartnerLinkActions } from "./forms";
import { Badge, btn, Card, CardTitle, EmptyState, formatDate } from "@/components/ui";
import { partnerUrl, partnerUrlLabel } from "@/lib/partner-link";
import type { PartnerStats } from "@/lib/partner-bot";

export type PartnerRow = PartnerStats;

export function PartnersView({ writable, partners }: { writable: boolean; partners: PartnerRow[] }) {
  return (
    <>
      <Card>
        <CardTitle>Hamkor qoʻshish</CardTitle>
        <p className="-mt-2 mb-5 text-[13px] leading-relaxed text-ink-2">
          F.I.Sh ni kiriting — ismi boʻyicha shaxsiy ariza havolasi avtomatik yaratiladi. Shu havoladan kelgan arizalar
          «Arizalar» yorligʻida va Telegram botda koʻrinadi.
        </p>
        <AddPartnerForm disabled={!writable} />
      </Card>

      <div className="mt-6 flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-bold text-ink">
          Hamkorlar <span className="font-medium text-ink-3">· {partners.length}</span>
        </h2>
      </div>

      {partners.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            icon={Handshake}
            title="Hali hamkor yoʻq"
            description="Yuqoridagi formadan birinchi hamkorni qoʻshing — uning havolasi shu yerda paydo boʻladi."
          />
        </div>
      ) : (
        <ul className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {partners.map((p) => {
            const url = partnerUrl(p.slug);
            return (
              <li key={p.id} className="min-w-0 rounded-card border border-line bg-surface p-4 sm:p-5">
                <div className="flex items-start gap-3.5">
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-accent-soft text-[15px] font-bold text-accent-soft-fg">
                    {p.full_name.slice(0, 1).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-[15px] font-bold text-ink">{p.full_name}</h3>
                      {p.is_active ? <Badge tone="success">Faol</Badge> : <Badge tone="neutral">Toʻxtatilgan</Badge>}
                    </div>
                    <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-ink-3">
                      <CalendarDays className="size-3.5" strokeWidth={1.9} /> Qoʻshilgan: {formatDate(p.created_at)}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex items-center gap-2 rounded-[10px] bg-surface-2 py-1.5 pl-3.5 pr-1.5">
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-w-0 flex-1 truncate font-mono text-[13px] font-semibold text-accent-text hover:underline"
                  >
                    {partnerUrlLabel(p.slug)}
                  </a>
                  <PartnerLinkActions url={url} />
                </div>

                <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                  <Stat icon={ListChecks} label="Jami" value={p.total} />
                  <Stat icon={Inbox} label="Yangi" value={p.fresh} accent={p.fresh > 0} />
                  <Stat icon={Sparkles} label="Bugun" value={p.today} />
                </dl>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                  <Link href={`/hamkorlar/arizalar?hamkor=${p.id}`} className={btn("secondary", "sm")}>
                    <Inbox className="size-4" /> Arizalari
                  </Link>
                  {writable ? (
                    <>
                      <form action={togglePartner}>
                        <input type="hidden" name="id" value={p.id} />
                        <input type="hidden" name="active" value={p.is_active ? "0" : "1"} />
                        <button type="submit" className={btn("ghost", "sm")}>
                          <Power className="size-4" /> {p.is_active ? "Toʻxtatish" : "Yoqish"}
                        </button>
                      </form>
                      <span className="ml-auto">
                        <DeletePartnerButton id={p.id} name={p.full_name} total={p.total} />
                      </span>
                    </>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  accent = false,
}: {
  icon: typeof Inbox;
  label: string;
  value: number;
  accent?: boolean;
}) {
  return (
    <div className={`rounded-[10px] border px-2 py-2.5 ${accent ? "border-accent/30 bg-accent-soft" : "border-line"}`}>
      <dt className="flex items-center justify-center gap-1 text-[11.5px] text-ink-3">
        <Icon className="size-3.5" strokeWidth={1.9} /> {label}
      </dt>
      <dd className={`mt-0.5 text-[18px] font-bold tabular-nums ${accent ? "text-accent-soft-fg" : "text-ink"}`}>{value}</dd>
    </div>
  );
}
