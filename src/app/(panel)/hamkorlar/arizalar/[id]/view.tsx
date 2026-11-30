import Link from "next/link";
import { ArrowLeft, CalendarDays, Clock, Handshake, Link2, Phone, Send, Ticket, Users } from "lucide-react";

import { DeletePartnerApplication, PartnerConvertButton, PartnerNoteForm, PartnerStatusSwitcher } from "./detail-actions";
import { Badge, Card, CardTitle, formatDateTime } from "@/components/ui";
import { AGE_RANGE_LABELS, GENDER_LABELS, STATUS_LABELS, STATUS_TONES, type ApplicationStatus } from "@/lib/constants";
import { partnerUrlLabel } from "@/lib/partner-link";
import type { PartnerApplicationRow } from "../view";

type Person = { full_name: string | null; email: string } | null;
export type PartnerNote = { id: string; body: string; created_at: string; author: Person };
export type PartnerHistory = {
  id: string;
  from_status: ApplicationStatus | null;
  to_status: ApplicationStatus;
  created_at: string;
  changed_by_user: Person;
};

export function PartnerApplicationDetail({
  application,
  notes,
  history,
  writable,
}: {
  application: PartnerApplicationRow;
  notes: PartnerNote[];
  history: PartnerHistory[];
  writable: boolean;
}) {
  const status = application.status as ApplicationStatus;
  const tgHref = application.telegram.startsWith("@")
    ? `https://t.me/${application.telegram.slice(1)}`
    : `tel:${application.telegram}`;
  const facts = [
    { icon: Phone, label: "Telefon", value: application.phone, href: `tel:${application.phone}` },
    { icon: Send, label: "Telegram", value: application.telegram, href: tgHref },
    { icon: Users, label: "Jins", value: GENDER_LABELS[application.gender] ?? application.gender },
    { icon: CalendarDays, label: "Yosh oraligʻi", value: AGE_RANGE_LABELS[application.age_range] ?? application.age_range },
    { icon: Ticket, label: "Promokod", value: application.promo_code ?? "—" },
    {
      icon: Handshake,
      label: "Hamkor",
      value: `${application.partner_name}${application.partner_id ? "" : " (oʻchirilgan)"}`,
      href: application.partner_id ? `/hamkorlar/arizalar?hamkor=${application.partner_id}` : undefined,
    },
    { icon: Link2, label: "Havola", value: partnerUrlLabel(application.partner_slug) },
  ];

  return (
    <>
      <Link href="/hamkorlar/arizalar" className="inline-flex items-center gap-2 text-[13px] font-medium text-ink-2 hover:text-accent-text">
        <ArrowLeft className="size-4" />
        Hamkor arizalari
      </Link>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-[20px] font-bold leading-tight tracking-[-0.02em] text-ink sm:text-[22px]">{application.full_name}</h2>
          <p className="mt-1 text-[13px] text-ink-2">Qabul qilindi: {formatDateTime(application.created_at)}</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          <Badge tone={STATUS_TONES[status] ?? "neutral"}>{STATUS_LABELS[status] ?? status}</Badge>
          {writable ? <DeletePartnerApplication id={application.id} /> : null}
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          <Card>
            <CardTitle>Ariza maʼlumotlari</CardTitle>
            <dl className="grid gap-4 sm:grid-cols-2">
              {facts.map((fact) => (
                <div key={fact.label} className="flex items-start gap-3">
                  <fact.icon className="mt-0.5 size-[18px] shrink-0 text-accent-text" strokeWidth={1.8} />
                  <div className="min-w-0">
                    <dt className="text-[12px] text-ink-3">{fact.label}</dt>
                    <dd className="mt-0.5 break-words text-[14px] font-semibold text-ink">
                      {fact.href ? (
                        <a
                          href={fact.href}
                          target={fact.href.startsWith("http") ? "_blank" : undefined}
                          rel="noopener noreferrer"
                          className="hover:text-accent-text hover:underline"
                        >
                          {fact.value}
                        </a>
                      ) : (
                        fact.value
                      )}
                    </dd>
                  </div>
                </div>
              ))}
            </dl>
          </Card>

          <Card>
            <CardTitle>Statusni oʻzgartirish</CardTitle>
            <PartnerStatusSwitcher id={application.id} current={status} disabled={!writable} />
          </Card>

          <Card>
            <CardTitle>Ichki izohlar</CardTitle>
            <PartnerNoteForm id={application.id} disabled={!writable} />
            {notes.length > 0 ? (
              <ul className="mt-5 space-y-3 border-t border-line pt-5">
                {notes.map((note) => (
                  <li key={note.id} className="rounded-[10px] bg-surface-2 px-4 py-3">
                    <p className="whitespace-pre-line text-[13.5px] leading-relaxed text-ink">{note.body}</p>
                    <p className="mt-2 text-[12px] text-ink-3">
                      {note.author?.full_name || note.author?.email || "Admin"} · {formatDateTime(note.created_at)}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-5 border-t border-line pt-5 text-[13px] text-ink-3">Hali izoh qoldirilmagan.</p>
            )}
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <CardTitle>Nomzodga aylantirish</CardTitle>
            <PartnerConvertButton id={application.id} disabled={!writable} convertedId={application.converted_candidate_id} />
          </Card>

          <Card>
            <CardTitle>Status tarixi</CardTitle>
            {history.length > 0 ? (
              <ol className="space-y-4">
                {history.map((entry, index) => (
                  <li key={entry.id} className="flex gap-3">
                    <span className="relative flex w-3 shrink-0 justify-center">
                      <span className="z-10 mt-1.5 size-[9px] rounded-full bg-accent-text" />
                      {index < history.length - 1 ? (
                        <span aria-hidden className="absolute left-1/2 top-2 h-full w-px -translate-x-1/2 bg-line-strong" />
                      ) : null}
                    </span>
                    <div className="min-w-0 pb-1">
                      <p className="text-[13px] font-semibold text-ink">
                        {entry.from_status
                          ? `${STATUS_LABELS[entry.from_status]} → ${STATUS_LABELS[entry.to_status]}`
                          : STATUS_LABELS[entry.to_status]}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-ink-3">
                        <Clock className="size-3" strokeWidth={2} />
                        {formatDateTime(entry.created_at)}
                        {entry.changed_by_user ? ` · ${entry.changed_by_user.full_name || entry.changed_by_user.email}` : ""}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-[13px] text-ink-3">Tarix boʻsh.</p>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
