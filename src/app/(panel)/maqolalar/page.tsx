import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  formatDateTime,
  PageHeader,
  Card,
  inputClass,
  btn,
} from "@/components/ui";
export const dynamic = "force-dynamic";
export default async function ArticlesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  await requireAdmin();
  const db = createAdminClient(),
    { q, status } = await searchParams;
  let request = db
    .from("articles")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(500);
  if (
    status &&
    ["pending", "published", "rejected", "archived"].includes(status)
  )
    request = request.eq("status", status);
  const { data: articles, error } = await request;
  if (error)
    throw new Error("Maqolalar yuklanmadi. 2.5 migratsiyasini tekshiring.");
  const ids = [...new Set((articles ?? []).map((a) => a.author_id))];
  const { data: authors } = ids.length
    ? await db
        .from("candidates")
        .select("id,full_name,portrait_url")
        .in("id", ids)
    : { data: [] };
  const names = new Map((authors ?? []).map((c) => [c.id, c]));
  const { data: likes } = (articles ?? []).length
    ? await db
        .from("member_likes")
        .select("article_id")
        .in(
          "article_id",
          articles!.map((a) => a.id),
        )
    : { data: [] };
  const labels: Record<string, string> = {
    pending: "Tasdiqlanishi kutilmoqda",
    published: "Nashr etilgan",
    rejected: "Rad etilgan",
    archived: "Arxivlangan",
  };
  const rows = (articles ?? []).filter(
    (a) =>
      !q ||
      `${a.title} ${names.get(a.author_id)?.full_name}`
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  return (
    <>
      <PageHeader
        title="Maqolalar"
        description="VIP aʼzolar yuborgan maqolalarni koʻrib chiqing."
      />
      <form className="my-5 flex flex-wrap gap-3">
        <input
          name="q"
          defaultValue={q}
          placeholder="F.I.Sh yoki sarlavha"
          className={inputClass}
        />
        <select name="status" defaultValue={status} className={inputClass}>
          <option value="">Barcha holatlar</option>
          {Object.entries(labels).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <button className={btn("primary")}>Qidirish</button>
      </form>
      <Card>
        <ul className="divide-y divide-line">
          {rows.map((a) => (
            <li key={a.id} className="py-4">
              <Link
                href={`/maqolalar/${a.id}`}
                className="flex items-center gap-3"
              >
                {a.image_url ? (
                  <img
                    src={a.image_url}
                    alt=""
                    className="h-14 w-20 rounded-lg object-cover"
                  />
                ) : null}
                {names.get(a.author_id)?.portrait_url ? (
                  <img
                    src={names.get(a.author_id)!.portrait_url!}
                    alt=""
                    className="size-9 rounded-full object-cover"
                  />
                ) : null}
                <div>
                  <strong>{a.title}</strong>
                  <p className="text-sm text-ink-3">
                    {names.get(a.author_id)?.full_name} · {labels[a.status]} ·{" "}
                    {formatDateTime(a.created_at)} · {a.view_count} koʻrish ·{" "}
                    {(likes ?? []).filter((l) => l.article_id === a.id).length}{" "}
                    Like
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
        {!rows.length ? <p>Maqola topilmadi.</p> : null}
      </Card>
    </>
  );
}
