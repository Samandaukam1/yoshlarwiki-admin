import type { Metadata } from "next";

import { PartnerApplicationsView } from "./view";
import { canWrite, requireAdmin } from "@/lib/auth";
import type { ApplicationStatus } from "@/lib/constants";
import { startOfTodayTashkent } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Hamkor arizalari" };
export const dynamic = "force-dynamic";

const PER_PAGE = 25;

function periodStart(period: string | undefined): string | null {
  if (period === "today") return startOfTodayTashkent();
  if (period === "7" || period === "30") return new Date(Date.now() - Number(period) * 86_400_000).toISOString();
  return null;
}

export default async function PartnerApplicationsPage(props: PageProps<"/hamkorlar/arizalar">) {
  const admin = await requireAdmin();
  const searchParams = await props.searchParams;
  const str = (key: string) => {
    const value = searchParams[key];
    return typeof value === "string" && value ? value : undefined;
  };

  const page = Math.max(1, Number.parseInt(str("sahifa") ?? "1", 10) || 1);
  const supabase = await createClient();

  let query = supabase
    .from("partner_applications")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PER_PAGE, page * PER_PAGE - 1);

  const partner = str("hamkor");
  const status = str("status");
  const gender = str("jins");
  const age = str("yosh");
  const term = str("q");

  if (partner && /^[0-9a-f-]{36}$/.test(partner)) query = query.eq("partner_id", partner);
  if (status) query = query.eq("status", status as ApplicationStatus);
  if (gender) query = query.eq("gender", gender as "ayol" | "erkak");
  if (age) query = query.eq("age_range", age as never);
  const since = periodStart(str("sana"));
  if (since) query = query.gte("created_at", since);
  if (term) {
    const safe = term.replace(/[%,()]/g, " ").trim();
    if (safe) query = query.or(`full_name.ilike.%${safe}%,phone.ilike.%${safe}%,telegram.ilike.%${safe}%`);
  }

  const validPartner = partner && /^[0-9a-f-]{36}$/.test(partner) ? partner : null;
  let clearQuery = supabase.from("partner_applications").select("id", { count: "exact", head: true });
  if (validPartner) clearQuery = clearQuery.eq("partner_id", validPartner);

  const [{ data: rows, count }, { data: partners }, { count: clearTotal }] = await Promise.all([
    query,
    supabase.from("partners").select("id, full_name").order("full_name"),
    clearQuery,
  ]);

  const total = count ?? 0;
  const pages = Math.ceil(total / PER_PAGE);

  const pageHref = (target: number) => {
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries(searchParams)) {
      if (typeof value === "string" && value && key !== "sahifa") next.set(key, value);
    }
    if (target > 1) next.set("sahifa", String(target));
    const qs = next.toString();
    return `/hamkorlar/arizalar${qs ? `?${qs}` : ""}`;
  };

  return (
    <PartnerApplicationsView
      rows={rows ?? []}
      total={total}
      page={page}
      pages={pages}
      partners={partners ?? []}
      status={status}
      pageHref={pageHref}
      writable={canWrite(admin)}
      clearTotal={clearTotal ?? 0}
      activePartner={(partners ?? []).find((p) => p.id === validPartner) ?? null}
    />
  );
}
