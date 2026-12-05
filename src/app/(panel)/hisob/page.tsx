import Link from "next/link";
import type { Metadata } from "next";
import { KeyRound } from "lucide-react";
import { AccountCard } from "../nomzodlar/[id]/account-card";
import { VipCard } from "../nomzodlar/[id]/vip-card";
import { Card, EmptyState, PageHeader, btn, inputClass } from "@/components/ui";
import { canWrite, requireAdmin } from "@/lib/auth";
import { USER_SITE_URL } from "@/lib/config";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { isVipTheme } from "@/lib/vip-theme";

export const metadata: Metadata = { title: "Aʼzolarni boshqarish" };
export const dynamic = "force-dynamic";

export default async function AccountsPage({ searchParams }: PageProps<"/hisob">) {
  const admin = await requireAdmin();
  if (!canWrite(admin)) {
    return <EmptyState icon={KeyRound} title="Ruxsat yoʻq" description="Hisoblarni boshqarish uchun tahrirlash huquqi kerak." />;
  }
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim() : "";
  const id = typeof params.nomzod === "string" ? params.nomzod : "";
  const db = await createClient();
  let request = db.from("candidates").select("id, full_name, is_vip").order("full_name").limit(50);
  const safe = query.replace(/[%_]/g, " ").trim();
  if (safe) request = request.ilike("full_name", `%${safe}%`);
  const { data: candidates, error } = await request;
  if (error) throw new Error("Nomzodlarni yuklab boʻlmadi.");
  const { data: candidate, error: candidateError } = id
    ? await db.from("candidates").select("id, full_name, is_vip, vip_theme, vip_until").eq("id", id).maybeSingle()
    : { data: null, error: null };
  if (candidateError) throw new Error("Nomzodni yuklab boʻlmadi.");
  const { data: account, error: accountError } = candidate
    ? await createAdminClient().from("candidate_accounts").select("*").eq("candidate_id", candidate.id).maybeSingle()
    : { data: null, error: null };
  if (accountError) throw new Error("Hisobni yuklab boʻlmadi.");

  return <>
    <PageHeader title="Aʼzolarni boshqarish" description="Nomzodni topib, saytga kirish hisobini va VIP holatini boshqaring." />
    <form className="mt-6 flex gap-3" action="/hisob">
      <input aria-label="F.I.Sh bo‘yicha qidirish" name="q" defaultValue={query} placeholder="F.I.Sh bo‘yicha qidirish" className={inputClass} />
      <button type="submit" className={btn("primary")}>Qidirish</button>
    </form>
    <div className="mt-6 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Card>
        {candidates?.length ? <ul className="divide-y divide-line">{candidates.map((item) => {
          const href = new URLSearchParams({ nomzod: item.id });
          if (query) href.set("q", query);
          return <li key={item.id}><Link href={`/hisob?${href}`} aria-current={item.id === id ? "page" : undefined} className={`flex items-center justify-between gap-3 rounded-lg px-3 py-3 text-sm hover:bg-surface-hover ${item.id === id ? "bg-accent-soft text-accent-text" : "text-ink"}`}>
            <span>{item.full_name}</span>{item.is_vip ? <span className="text-xs font-semibold">VIP</span> : null}
          </Link></li>;
        })}</ul> : <p className="text-sm text-ink-3">Nomzod topilmadi.</p>}
        {candidates?.length === 50 ? <p className="mt-3 text-xs text-ink-3">Dastlabki 50 ta natija. Aniqroq ism bilan qidiring.</p> : null}
      </Card>
      <div className="space-y-5">
        {candidate ? <>
          <h2 className="text-xl font-semibold text-ink">{candidate.full_name}</h2>
          <AccountCard key={`account-${candidate.id}`} candidateId={candidate.id} candidateName={candidate.full_name} loginUrl={`${USER_SITE_URL}/kirish`} disabled={false} initial={account ? { login: account.login, password: null, createdAt: account.created_at, expiresAt: account.expires_at, lastLoginAt: account.last_login_at, frozenAt:account.frozen_at } : null} />
          <VipCard expiresAt={candidate.vip_until} key={`vip-${candidate.id}`} candidateId={candidate.id} initial={candidate.is_vip} theme={isVipTheme(candidate.vip_theme) ? candidate.vip_theme : "default"} disabled={false} />
        </> : <EmptyState icon={KeyRound} title={id ? "Nomzod topilmadi" : "Nomzodni tanlang"} description="Hisob yaratish va VIP boshqaruvi uchun roʻyxatdan nomzodni tanlang." />}
      </div>
    </div>
  </>;
}
