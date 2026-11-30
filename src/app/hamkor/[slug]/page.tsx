import type { Metadata } from "next";
import { LinkIcon } from "lucide-react";

import { PartnerApplyForm } from "./form";
import { YoshlarWikiLogo } from "../../../../components/brand/YoshlarWikiLogo";
import { createAdminClient } from "@/lib/supabase/admin";
import { adminBaseUrl } from "@/lib/telegram";

export const dynamic = "force-dynamic";

type PublicPartner = { id: string; full_name: string; slug: string } | null;

async function loadPartner(slug: string): Promise<PublicPartner> {
  if (!/^[a-z0-9-]{1,60}$/i.test(slug)) return null;
  const { data } = await createAdminClient().rpc("get_partner_public", { p_slug: slug });
  return (data as unknown as PublicPartner) ?? null;
}

export async function generateMetadata(props: PageProps<"/hamkor/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const partner = await loadPartner(slug);
  return {
    title: partner ? "Ariza qoldirish" : "Havola topilmadi",
    description: "YoshlarWiki’ga ariza qoldiring — profilingizni biz bilan yarating.",
    robots: { index: false, follow: false },
  };
}

export default async function PartnerApplyPage(props: PageProps<"/hamkor/[slug]">) {
  const { slug } = await props.params;
  const partner = await loadPartner(slug);
  if (!partner) return <InvalidLink />;
  // Sahifa yoshlarwiki.uz orqali ochilganda ham rasmlar admin paneldan yuklansin.
  const assetBase = await adminBaseUrl();
  return <PartnerApplyForm slug={partner.slug} partnerName={partner.full_name} assetBase={assetBase} />;
}

function InvalidLink() {
  return (
    <main className="grid min-h-dvh place-items-center bg-bg px-5">
      <div className="w-full max-w-[420px] text-center">
        <YoshlarWikiLogo variant="horizontal" className="mx-auto h-9 w-auto" priority />
        <div className="mt-10 rounded-panel border border-line bg-surface p-8 shadow-yw">
          <span className="mx-auto grid size-12 place-items-center rounded-xl bg-danger-soft text-danger">
            <LinkIcon className="size-6" strokeWidth={1.8} />
          </span>
          <h1 className="mt-5 text-[20px] font-bold tracking-[-0.02em] text-ink">Havola topilmadi</h1>
          <p className="mt-2 text-[14px] leading-relaxed text-ink-2">
            Bu hamkor havolasi mavjud emas yoki vaqtincha oʻchirilgan. Ariza qoldirish uchun{" "}
            <a href="https://yoshlarwiki.uz" className="font-semibold text-accent-text hover:underline">
              yoshlarwiki.uz
            </a>{" "}
            saytiga oʻting.
          </p>
        </div>
      </div>
    </main>
  );
}
