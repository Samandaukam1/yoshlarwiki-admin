import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { PartnerApplicationDetail, type PartnerHistory, type PartnerNote } from "./view";
import { canWrite, requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Hamkor arizasi" };
export const dynamic = "force-dynamic";

export default async function PartnerApplicationPage(props: PageProps<"/hamkorlar/arizalar/[id]">) {
  const admin = await requireAdmin();
  const { id } = await props.params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();

  const supabase = await createClient();
  const { data: application } = await supabase.from("partner_applications").select("*").eq("id", id).maybeSingle();
  if (!application) notFound();

  const [{ data: notes }, { data: history }] = await Promise.all([
    supabase
      .from("partner_application_notes")
      .select("id, body, created_at, author:admin_users(full_name, email)")
      .eq("application_id", id)
      .order("created_at", { ascending: false }),
    supabase
      .from("partner_application_status_history")
      .select("id, from_status, to_status, created_at, changed_by_user:admin_users(full_name, email)")
      .eq("application_id", id)
      .order("created_at", { ascending: false }),
  ]);

  return (
    <PartnerApplicationDetail
      application={application}
      notes={(notes ?? []) as unknown as PartnerNote[]}
      history={(history ?? []) as unknown as PartnerHistory[]}
      writable={canWrite(admin)}
    />
  );
}
