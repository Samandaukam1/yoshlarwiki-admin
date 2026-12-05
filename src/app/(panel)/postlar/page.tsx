import { requireAdmin, canWrite } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { BulkPostTable, type BulkRow } from "../nomzodlar/bulk-table";
import { formatDateTime, PageHeader, inputClass, btn } from "@/components/ui";
import { USER_SITE_URL } from "@/lib/config";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export default async function PostsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const admin = await requireAdmin(),
    db = await createClient(),
    { q } = await searchParams;
  let query = db
    .from("candidates")
    .select(
      "id,full_name,slug,portrait_url,post_url,is_vip,view_count,updated_at,category:categories!candidates_primary_category_id_fkey(name)",
    )
    .eq("status", "published")
    .order("full_name")
    .limit(1000);
  if (q) query = query.ilike("full_name", `%${q.replace(/[%_]/g, "")}%`);
  const { data, error } = await query;
  if (error) throw new Error("Postlar yuklanmadi.");
  const rows = (data ?? []).map((c) => ({
    ...c,
    status: "published",
    status_label: "Nashr etilgan",
    status_tone: "success",
    category: (c.category as { name: string } | null)?.name ?? null,
    updated_label: formatDateTime(c.updated_at),
    account_expires_at: null,
  })) as BulkRow[];
  return (
    <>
      <PageHeader
        title="Postlar"
        description="Telegram postlarini yuborish, qayta yuborish va tahrirlash."
      />
      <form className="mt-5 flex gap-3">
        <input
          name="q"
          defaultValue={q}
          placeholder="F.I.Sh boʻyicha qidirish"
          aria-label="F.I.Sh"
          className={inputClass}
        />
        <button className={btn("primary")}>Qidirish</button>
      </form>
      <BulkPostTable
        rows={rows}
        siteUrl={USER_SITE_URL}
        writable={canWrite(admin)}
      />
    </>
  );
}
