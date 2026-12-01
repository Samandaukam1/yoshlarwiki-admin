import type { Metadata } from "next";
import { Plus, Users } from "lucide-react";

import { BulkPostTable, type BulkRow } from "./bulk-table";

import { CandidateFilters } from "./filters";
import {
  ButtonLink,
  EmptyState,
  formatDateTime,
  PageHeader,
  Pagination,
  pageParam,
} from "@/components/ui";
import { canWrite, requireAdmin } from "@/lib/auth";
import {
  CANDIDATE_STATUS_LABELS,
  CANDIDATE_STATUS_TONES,
  type CandidateStatus,
} from "@/lib/constants";
import { syncAnketaCandidates } from "@/lib/anketa-server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { USER_SITE_URL } from "@/lib/config";
import { getInstagramStatus } from "@/lib/instagram";
import { sanitizeAnswers, normalizeUsername } from "@/lib/anketa";

export const metadata: Metadata = { title: "Nomzodlar" };
export const dynamic = "force-dynamic";

// Collab (Instagramga joylash) bir necha soniya oladi.
export const maxDuration = 60;

const PER_PAGE = 50;

export default async function CandidatesPage(props: PageProps<"/nomzodlar">) {
  const admin = await requireAdmin();
  const writable = canWrite(admin);
  const searchParams = await props.searchParams;

  const str = (key: string) => {
    const value = searchParams[key];
    return typeof value === "string" && value ? value : undefined;
  };

  const status = str("status");
  const term = str("q");
  const page = pageParam(searchParams.sahifa);
  // Anketa to'ldirganlarning HAMMASI Nomzodlarda bo'ladi: profili hali yo'qlari shu yerda qo'shiladi
  // (anketalar o'z joyida qoladi).
  if (writable) await syncAnketaCandidates(500).catch(() => 0);

  const supabase = await createClient();

  let query = supabase
    .from("candidates")
    .select("*, category:categories!candidates_primary_category_id_fkey(name)", {
      count: "exact",
    })
    .order("updated_at", { ascending: false })
    .range((page - 1) * PER_PAGE, page * PER_PAGE - 1);

  if (status) query = query.eq("status", status as CandidateStatus);
  if (term) {
    const safe = term.replace(/[%,()]/g, " ").trim();
    if (safe) query = query.or(`full_name.ilike.%${safe}%,title.ilike.%${safe}%`);
  }

  const { data: rows, count } = await query;

  // Saytga kirish hisoblari muddati (ro'yxatda jonli hisoblagich).
  const ids = (rows ?? []).map((row) => row.id);
  const { data: accounts } = ids.length
    ? await createAdminClient()
        .from("candidate_accounts")
        .select("candidate_id, expires_at")
        .in("candidate_id", ids)
        .then((r) => r, () => ({ data: null }))
    : { data: null };
  const expiry = new Map((accounts ?? []).map((a) => [a.candidate_id, a.expires_at]));
  const siteUrl = USER_SITE_URL;
  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PER_PAGE));

  // Collab oynasida nomzodning Instagram niki oldindan yozilib turadi (anketadan).
  const { data: anketaNicks } = ids.length
    ? await createAdminClient()
        .from("anketalar")
        .select("candidate_id, answers, answers_fixed")
        .in("candidate_id", ids)
        .then((r) => r, () => ({ data: null }))
    : { data: null };
  const nicks = new Map<string, string>();
  for (const row of anketaNicks ?? []) {
    const nick = normalizeUsername(sanitizeAnswers(row.answers_fixed ?? row.answers).instagram);
    if (row.candidate_id && nick) nicks.set(row.candidate_id, nick);
  }
  const instagram = await getInstagramStatus().catch(() => null);

  return (
    <>
      <PageHeader
        title="Nomzodlar"
        description={`${count ?? 0} ta profil`}
      >
        <ButtonLink href="/nomzodlar/yangi">
          <Plus className="size-4" strokeWidth={2.2} />
          Yangi nomzod
        </ButtonLink>
      </PageHeader>

      <div className="mt-6">
        <CandidateFilters />
      </div>

      {!rows || rows.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            icon={Users}
            title="Nomzod topilmadi"
            description="Yangi nomzod qoʻshing yoki filtrlarni oʻzgartiring."
            action={
              <ButtonLink href="/nomzodlar/yangi" size="sm">
                <Plus className="size-4" strokeWidth={2.2} />
                Yangi nomzod
              </ButtonLink>
            }
          />
        </div>
      ) : (
        <BulkPostTable
          siteUrl={siteUrl}
          writable={writable}
          instagram={instagram?.connected ? { username: instagram.username } : null}
          rows={rows.map((item) => {
            const candidateStatus = item.status as CandidateStatus;
            return {
              id: item.id,
              full_name: item.full_name,
              slug: item.slug,
              portrait_url: item.portrait_url,
              status: item.status,
              status_label: CANDIDATE_STATUS_LABELS[candidateStatus] ?? candidateStatus,
              status_tone: CANDIDATE_STATUS_TONES[candidateStatus] ?? "neutral",
              category: (item.category as { name: string } | null)?.name ?? null,
              view_count: item.view_count,
              updated_label: formatDateTime(item.updated_at),
              post_url: item.post_url,
              account_expires_at: expiry.get(item.id) ?? null,
              is_vip: item.is_vip,
              instagram_nick: nicks.get(item.id) ?? null,
              instagram_post_url: item.instagram_post_url ?? null,
              instagram_collab: item.instagram_collab ?? null,
            } satisfies BulkRow;
          })}
        />
      )}

      <Pagination
        basePath="/nomzodlar"
        params={{ status, q: term }}
        page={page}
        totalPages={totalPages}
      />
    </>
  );
}
