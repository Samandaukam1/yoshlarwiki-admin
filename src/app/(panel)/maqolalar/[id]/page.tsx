import { notFound } from "next/navigation";
import { canWrite, requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { PageHeader, Card } from "@/components/ui";
import { ArticleForm } from "./form";
export const dynamic = "force-dynamic";
export default async function ArticlePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const admin = await requireAdmin(),
    { id } = await params;
  if (!/^[1-9]\d*$/.test(id)) notFound();
  const { data } = await createAdminClient()
    .from("articles")
    .select("*")
    .eq("id", Number(id))
    .maybeSingle();
  if (!data) notFound();
  return (
    <>
      <PageHeader title={data.title} description={`Maqola #${data.id}`} />
      <Card className="mt-5">
        <ArticleForm article={data} disabled={!canWrite(admin)} />
      </Card>
    </>
  );
}
