import { HamkorTabs } from "./tabs";
import { PageHeader } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";

export default async function HamkorLayout({ children }: LayoutProps<"/hamkorlar">) {
  const supabase = await createClient();
  const { count } = await supabase
    .from("partner_applications")
    .select("id", { count: "exact", head: true })
    .eq("status", "yangi");

  return (
    <>
      <PageHeader
        title="Hamkor"
        description="Hamkorlarning shaxsiy ariza havolalari, ulardan kelgan arizalar va Telegram bot."
      />
      <HamkorTabs newCount={count ?? 0} />
      <div className="mt-6">{children}</div>
    </>
  );
}
