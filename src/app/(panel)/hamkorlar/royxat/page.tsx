import type { Metadata } from "next";

import { PartnersView } from "./view";
import { canWrite, requireAdmin } from "@/lib/auth";
import { getPartnerStats } from "@/lib/partner-bot";

export const metadata: Metadata = { title: "Hamkorlar" };
export const dynamic = "force-dynamic";

export default async function PartnersPage() {
  const admin = await requireAdmin();
  const partners = await getPartnerStats().catch(() => []);
  return <PartnersView writable={canWrite(admin)} partners={partners} />;
}
