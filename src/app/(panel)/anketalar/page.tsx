import Link from "next/link";
import type { Metadata } from "next";
import { Bot, PencilLine } from "lucide-react";

import { AnketaTable } from "./table";
import { LiveRefresh } from "./live-refresh";
import { ButtonLink, EmptyState, PageHeader, Pagination, pageParam } from "@/components/ui";
import { canWrite, requireAdmin } from "@/lib/auth";
import { cleanupExpiredLinks } from "@/lib/anketa-server";
import { startOfTodayTashkent } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Anketalar" };
export const dynamic = "force-dynamic";

const PER_PAGE = 50;

/** To'ldirib yuborilgan anketalar (rad etilganlardan tashqari). */
const FILLED = ["yuborildi", "tasdiqlandi", "nashr_etildi"] as const;

const FILTERS = [
  { value: "", label: "Toʻldirilganlar" },
  { value: "toldirilmoqda", label: "Toʻldirilmoqda" },
  { value: "tasdiqlandi", label: "Chop etilmoqda" },
  { value: "rad_etildi", label: "Rad etilgan" },
  { value: "bugun", label: "Bugun" },
] as const;

type Filter = (typeof FILTERS)[number]["value"];

export default async function AnketalarPage(props: PageProps<"/anketalar">) {
  const admin = await requireAdmin();
  // Muddati o'tgan havolalar Supabase'dan avtomatik o'chiriladi.
  await cleanupExpiredLinks();
  const params = await props.searchParams;
  const raw = typeof params.holat === "string" ? params.holat : "";
  // Eski havola (?davr=bugun) ham ishlaydi.
  const holat: Filter =
    params.davr === "bugun" ? "bugun" : (FILTERS.find((f) => f.value === raw)?.value ?? "");
  const page = pageParam(params.sahifa);

  const supabase = await createClient();
  let query = supabase
    .from("anketalar")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PER_PAGE, page * PER_PAGE - 1);

  if (holat === "") query = query.in("status", [...FILLED]);
  else if (holat === "bugun") query = query.gte("created_at", startOfTodayTashkent());
  else query = query.eq("status", holat);

  const { data: rows, count } = await query;
  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PER_PAGE));

  return (
    <>
      <LiveRefresh seconds={10} />
      <PageHeader
        title="Anketalar"
        description={`Anketa toʻldirganlar roʻyxati — ${count ?? 0} ta. Tahrirlash va post Nomzodlar boʻlimida.`}
      >
        <ButtonLink href="/bot" variant="secondary">
          <Bot className="size-4" /> Telegram bot
        </ButtonLink>
      </PageHeader>

      <div className="mt-6 flex flex-wrap gap-2">
        {FILTERS.map((f) => {
          const active = f.value === holat;
          return (
            <Link
              key={f.value || "all"}
              href={f.value ? `/anketalar?holat=${f.value}` : "/anketalar"}
              className={`inline-flex h-9 items-center rounded-[10px] border px-3.5 text-[13px] font-medium transition-colors ${
                active
                  ? "border-accent bg-accent-soft text-accent-soft-fg"
                  : "border-line bg-surface text-ink-2 hover:border-line-strong hover:text-ink"
              }`}
            >
              {f.label}
            </Link>
          );
        })}
      </div>

      <div className="mt-6">
        {rows?.length ? (
          <AnketaTable rows={rows} writable={canWrite(admin)} />
        ) : (
          <EmptyState
            icon={PencilLine}
            title="Anketa topilmadi"
            description="Nomzod anketani yuborgach shu yerda paydo boʻladi. Havola botdagi «Anketa yaratish» orqali beriladi."
          />
        )}
      </div>

      <Pagination
        basePath="/anketalar"
        params={{ holat: holat || undefined }}
        page={page}
        totalPages={totalPages}
      />
    </>
  );
}
