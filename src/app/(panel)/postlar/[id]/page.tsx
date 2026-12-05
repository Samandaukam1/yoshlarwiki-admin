import { notFound } from "next/navigation";
import { requireAdmin, canWrite } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { anketaForCandidate } from "@/lib/candidate-post";
import { buildOfficialText } from "@/lib/channel-post";
import { CandidatePhotoPost } from "../../nomzodlar/[id]/photo-post";
import { TelegramText } from "../../nomzodlar/[id]/telegram-text";
import { PageHeader } from "@/components/ui";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export default async function EditPost({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const admin = await requireAdmin(),
    { id } = await params,
    db = createAdminClient();
  const { data: candidate } = await db
    .from("candidates")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (!candidate) notFound();
  const { data: caption } = await db
    .from("site_settings")
    .select("value")
    .eq("key", `telegram_caption_${id}`)
    .maybeSingle();
  const source = await anketaForCandidate(db, id);
  const initial =
    typeof caption?.value === "string"
      ? caption.value
      : source.anketa
        ? buildOfficialText(source.anketa)
        : "";
  return (
    <>
      <PageHeader
        title={candidate.full_name}
        description="Mavjud Telegram posti: rasm va matn."
      />
      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <CandidatePhotoPost
          candidateId={id}
          name={candidate.full_name}
          portraitUrl={candidate.portrait_url}
          postImageUrl={candidate.post_image_url}
          postUrl={candidate.post_url}
          published={candidate.status === "published"}
          disabled={!canWrite(admin)}
        />
        <TelegramText id={id} initial={initial} disabled={!canWrite(admin)} />
      </div>
    </>
  );
}
