import Link from "next/link";
import { ChevronLeft, ChevronRight, Handshake, Inbox } from "lucide-react";

import { ClearPartnerApplications } from "./clear-all";
import { PartnerApplicationFilters } from "./filters";
import {
  Badge,
  EmptyState,
  formatDateTime,
  MobileItem,
  MobileList,
  TableWrap,
  Td,
  Th,
} from "@/components/ui";
import { AGE_RANGE_LABELS, GENDER_LABELS, STATUS_LABELS, STATUS_TONES, type ApplicationStatus } from "@/lib/constants";
import type { Database } from "@/lib/supabase/database.types";

export type PartnerApplicationRow = Database["public"]["Tables"]["partner_applications"]["Row"];

export function PartnerApplicationsView({
  rows,
  total,
  page,
  pages,
  partners,
  status,
  pageHref,
  writable = false,
  clearTotal = 0,
  activePartner = null,
}: {
  rows: PartnerApplicationRow[];
  total: number;
  page: number;
  pages: number;
  partners: { id: string; full_name: string }[];
  status?: string;
  pageHref: (page: number) => string;
  writable?: boolean;
  clearTotal?: number;
  activePartner?: { id: string; full_name: string } | null;
}) {
  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[15px] font-bold text-ink">
          Hamkor arizalari{" "}
          <span className="font-medium text-ink-3">
            · {total} ta{status ? ` — ${STATUS_LABELS[status as ApplicationStatus]}` : ""}
          </span>
        </h2>
        {writable ? <ClearPartnerApplications total={clearTotal} partner={activePartner} /> : null}
      </div>

      <div className="mt-4">
        <PartnerApplicationFilters partners={partners} />
      </div>

      {rows.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            icon={Inbox}
            title="Ariza topilmadi"
            description="Hamkor havolalaridan hali ariza kelmagan yoki tanlangan filtrlarga mos ariza yoʻq."
          />
        </div>
      ) : (
        <>
          <div className="mt-6 md:hidden">
            <MobileList>
              {rows.map((item) => (
                <MobileItem key={item.id} className="p-0">
                  <Link href={`/hamkorlar/arizalar/${item.id}`} className="block p-4">
                    <span className="flex items-start justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block truncate text-[14.5px] font-semibold text-ink">{item.full_name}</span>
                        <span className="mt-0.5 block text-[12.5px] tabular-nums text-ink-2">{item.phone}</span>
                      </span>
                      <Badge tone={STATUS_TONES[item.status] ?? "neutral"}>{STATUS_LABELS[item.status] ?? item.status}</Badge>
                    </span>
                    <span className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-ink-3">
                      <span className="inline-flex items-center gap-1 font-medium text-accent-text">
                        <Handshake className="size-3.5" strokeWidth={1.9} /> {item.partner_name}
                      </span>
                      <span className="max-w-full truncate">{item.telegram}</span>
                      <span>
                        {AGE_RANGE_LABELS[item.age_range] ?? item.age_range} · {GENDER_LABELS[item.gender] ?? item.gender}
                      </span>
                      <span className="tabular-nums">{formatDateTime(item.created_at)}</span>
                    </span>
                  </Link>
                </MobileItem>
              ))}
            </MobileList>
          </div>

          <div className="mt-6 hidden md:block">
            <TableWrap>
              <thead>
                <tr>
                  <Th>Ism familiya</Th>
                  <Th>Hamkor</Th>
                  <Th>Telefon</Th>
                  <Th>Telegram</Th>
                  <Th>Yosh / Jins</Th>
                  <Th>Status</Th>
                  <Th>Sana</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((item) => (
                  <tr key={item.id} className="transition-colors hover:bg-surface-hover">
                    <Td>
                      <Link href={`/hamkorlar/arizalar/${item.id}`} className="font-semibold text-ink hover:text-accent-text">
                        {item.full_name}
                      </Link>
                    </Td>
                    <Td className="whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                        <Handshake className="size-4 text-accent-text" strokeWidth={1.8} />
                        {item.partner_name}
                      </span>
                    </Td>
                    <Td className="whitespace-nowrap tabular-nums">{item.phone}</Td>
                    <Td className="max-w-[160px] truncate">{item.telegram}</Td>
                    <Td className="whitespace-nowrap">
                      {AGE_RANGE_LABELS[item.age_range] ?? item.age_range} · {GENDER_LABELS[item.gender] ?? item.gender}
                    </Td>
                    <Td>
                      <Badge tone={STATUS_TONES[item.status] ?? "neutral"}>{STATUS_LABELS[item.status] ?? item.status}</Badge>
                    </Td>
                    <Td className="whitespace-nowrap">{formatDateTime(item.created_at)}</Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          </div>

          {pages > 1 ? (
            <nav aria-label="Sahifalar" className="mt-6 flex items-center justify-center gap-1.5">
              {page > 1 ? (
                <Link href={pageHref(page - 1)} aria-label="Oldingi sahifa" className="grid size-10 place-items-center rounded-[10px] border border-line bg-surface hover:bg-surface-hover">
                  <ChevronLeft className="size-4" />
                </Link>
              ) : null}
              <span className="px-3 text-[13px] text-ink-2">
                {page} / {pages}
              </span>
              {page < pages ? (
                <Link href={pageHref(page + 1)} aria-label="Keyingi sahifa" className="grid size-10 place-items-center rounded-[10px] border border-line bg-surface hover:bg-surface-hover">
                  <ChevronRight className="size-4" />
                </Link>
              ) : null}
            </nav>
          ) : null}
        </>
      )}
    </>
  );
}
