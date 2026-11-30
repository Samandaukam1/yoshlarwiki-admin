import type { Metadata } from "next";

import { PartnerBotView } from "./view";
import { canWrite, requireAdmin } from "@/lib/auth";
import { getPartnerBotSettings } from "@/lib/partner-bot";
import { createAdminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Hamkor — Bot" };
export const dynamic = "force-dynamic";

export default async function PartnerBotPage() {
  const admin = await requireAdmin();
  const db = createAdminClient();

  const [settings, admins, partners, newCount, totalCount] = await Promise.all([
    getPartnerBotSettings().catch(() => null),
    db.from("partner_bot_admins").select("*").order("created_at").then((r) => r.data ?? []),
    db.from("partners").select("id, full_name").order("created_at").then((r) => r.data ?? []),
    db.from("partner_applications").select("id", { count: "exact", head: true }).eq("status", "yangi").then((r) => r.count ?? 0),
    db.from("partner_applications").select("id", { count: "exact", head: true }).then((r) => r.count ?? 0),
  ]);

  return (
    <PartnerBotView
      writable={canWrite(admin)}
      settings={settings}
      admins={admins}
      partners={partners}
      newCount={newCount}
      totalCount={totalCount}
    />
  );
}
