import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft, Award, Crown, ExternalLink, Eye, Trash2 } from "lucide-react";

import { CandidateEditForm, type CandidateFormValues } from "./edit-form";
import {
  SectionFeedbackProvider,
  AchievementsSection,
  CategoryPicker,
  EducationSection,
  ExperienceSection,
  ProjectsSection,
  SocialSection,
  StatusControls,
} from "./sections";
import { anketaForCandidate } from "@/lib/candidate-post";
import { buildOfficialText } from "@/lib/channel-post";
import { TelegramText } from "./telegram-text";
import { createAdminClient } from "@/lib/supabase/admin";
import { CandidatePhotoPost } from "./photo-post";
import { deleteCandidate } from "../actions";
import { Badge, btn, Card, CardTitle, PageHeader } from "@/components/ui";
import { canWrite, requireAdmin } from "@/lib/auth";
import {
  CANDIDATE_STATUS_LABELS,
  CANDIDATE_STATUS_TONES,
  type CandidateStatus,
} from "@/lib/constants";
import { createClient } from "@/lib/supabase/server";
import { USER_SITE_URL } from "@/lib/config";

export const metadata: Metadata = { title: "Nomzodni tahrirlash" };
export const dynamic = "force-dynamic";

export default async function EditCandidatePage(
  props: PageProps<"/nomzodlar/[id]">,
) {
  const admin = await requireAdmin();
  const { id } = await props.params;
  const supabase = await createClient();

  const { data: candidate } = await supabase
    .from("candidates")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!candidate) notFound();

  const [
    { data: regions },
    { data: categories },
    { data: linkedCategories },
    { data: education },
    { data: experience },
    { data: achievements },
    { data: projects },
    { data: socials },
  ] = await Promise.all([
    supabase.from("regions").select("id, name").order("sort_order"),
    supabase.from("categories").select("id, name").order("sort_order"),
    supabase.from("candidate_categories").select("category_id").eq("candidate_id", id),
    supabase.from("candidate_education").select("*").eq("candidate_id", id).order("sort_order"),
    supabase.from("candidate_experience").select("*").eq("candidate_id", id).order("sort_order"),
    supabase.from("candidate_achievements").select("*").eq("candidate_id", id).order("sort_order"),
    supabase.from("candidate_projects").select("*").eq("candidate_id", id).order("sort_order"),
    supabase.from("candidate_social_links").select("*").eq("candidate_id", id).order("sort_order"),
  ]);
  const { data: linkedAnketa } = await supabase
    .from("anketalar")
    .select("post_image_url")
    .eq("candidate_id", id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { data: caption } = await createAdminClient().from("site_settings").select("value").eq("key", `telegram_caption_${id}`).maybeSingle();
  let initialCaption = typeof caption?.value === "string" ? caption.value : "";
  if (!initialCaption && candidate.status === "published" && candidate.portrait_url) {
    const source = await anketaForCandidate(createAdminClient(), id);
    if (!("error" in source)) initialCaption = buildOfficialText(source.anketa);
  }
  const writable = canWrite(admin);
  const status = candidate.status as CandidateStatus;
  const siteUrl = USER_SITE_URL;

  return (
    <SectionFeedbackProvider candidateId={id}>
      <Link
        href="/nomzodlar"
        className="inline-flex items-center gap-2 text-[13px] font-medium text-ink-2 hover:text-accent-text"
      >
        <ArrowLeft className="size-4" />
        Nomzodlar
      </Link>

      <div className="mt-4">
        <PageHeader
          title={candidate.full_name}
          description={candidate.title ?? "Kasb koʻrsatilmagan"}
        >
          {candidate.is_vip ? (
            <span
              title="VIP profil"
              className="inline-flex h-7 items-center gap-1.5 rounded-full bg-[linear-gradient(135deg,#fff1b8_0%,#f5c84c_45%,#c9a227_100%)] px-3 text-[12px] font-extrabold tracking-[0.06em] text-[#3d2a00] shadow-[0_2px_10px_rgba(201,162,39,0.45)]"
            >
              <Crown className="size-3.5" strokeWidth={2.2} /> VIP
            </span>
          ) : null}
          <Badge tone={CANDIDATE_STATUS_TONES[status] ?? "neutral"}>
            {CANDIDATE_STATUS_LABELS[status] ?? status}
          </Badge>
          <a
            href={`${siteUrl}/yoshlar/${candidate.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            className={btn("secondary", "sm")}
          >
            {status === "published" ? (
              <ExternalLink className="size-4" strokeWidth={1.9} />
            ) : (
              <Eye className="size-4" strokeWidth={1.9} />
            )}
            {status === "published" ? "Saytda koʻrish" : "Havolani ochish"}
          </a>
          <Link href={`/sertifikatlar?nomzod=${candidate.id}`} className={btn("primary", "sm")}>
            <Award className="size-4" strokeWidth={1.9} />
            Sertifikat berish
          </Link>
        </PageHeader>
      </div>

      <div className="mt-7 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-5">
          <CandidateEditForm
            candidate={candidate as unknown as CandidateFormValues}
            regions={regions ?? []}
            categories={categories ?? []}
            disabled={!writable}
          />

          <EducationSection
            candidateId={id}
            items={education ?? []}
            disabled={!writable}
          />
          <ExperienceSection
            candidateId={id}
            items={experience ?? []}
            disabled={!writable}
          />
          <AchievementsSection
            candidateId={id}
            items={achievements ?? []}
            disabled={!writable}
          />
          <ProjectsSection
            candidateId={id}
            items={projects ?? []}
            disabled={!writable}
          />
          <SocialSection
            candidateId={id}
            items={socials ?? []}
            disabled={!writable}
          />
        </div>

        <div className="space-y-5">
          <Card>
            <CardTitle>Nashr holati</CardTitle>
            <StatusControls
              candidateId={id}
              current={status}
              disabled={!writable}
            />
            <p className="mt-4 text-[12.5px] leading-relaxed text-ink-3">
              Faqat <strong>Nashr etilgan</strong> profillar saytda koʻrinadi.
              Qoralama va arxiv profillar ommaga yopiq.
            </p>
          </Card>

          <TelegramText id={id} initial={initialCaption} disabled={!writable} />

          <CandidatePhotoPost
            candidateId={id}
            name={candidate.full_name}
            portraitUrl={candidate.portrait_url}
            postImageUrl={candidate.post_image_url ?? linkedAnketa?.post_image_url ?? null}
            postUrl={candidate.post_url}
            published={status === "published"}
            disabled={!writable}
          />

          <CategoryPicker
            candidateId={id}
            categories={categories ?? []}
            selected={(linkedCategories ?? []).map((row) => row.category_id)}
            disabled={!writable}
          />

          {writable ? (
            <Card>
              <CardTitle>Xavfli hudud</CardTitle>
              <form action={deleteCandidate}>
                <input type="hidden" name="id" value={id} />
                <p className="text-[12.5px] leading-relaxed text-ink-2">
                  Nomzod va unga bogʻliq barcha maʼlumotlar butunlay
                  oʻchiriladi. Buni ortga qaytarib boʻlmaydi.
                </p>
                <button type="submit" className={btn("danger", "sm", "mt-3")}>
                  <Trash2 className="size-4" strokeWidth={1.9} />
                  Nomzodni oʻchirish
                </button>
              </form>
            </Card>
          ) : null}
        </div>
      </div>
    </SectionFeedbackProvider>
  );
}
