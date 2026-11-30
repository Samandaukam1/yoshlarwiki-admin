"use client";

import { Loader2, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { clearPartnerApplications } from "./actions";
import { btn } from "@/components/ui";

/** «Arizalarni tozalash» — tanlangan hamkorniki yoki hammasi (tasdiqlash bilan). */
export function ClearPartnerApplications({
  total,
  partner,
}: {
  total: number;
  partner: { id: string; full_name: string } | null;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState("");

  const run = () => {
    const what = partner ? `«${partner.full_name}» hamkorining barcha arizalari` : "Barcha hamkor arizalari";
    if (!window.confirm(`${what} (${total} ta) butunlay oʻchirilsinmi? Buni ortga qaytarib boʻlmaydi.`)) return;
    start(async () => {
      const res = await clearPartnerApplications(partner?.id ?? null);
      setMessage(res.message);
      router.refresh();
    });
  };

  return (
    <span className="inline-flex items-center gap-2">
      {message ? <span className="text-[12.5px] text-ink-2">{message}</span> : null}
      <button type="button" onClick={run} disabled={pending || total === 0} className={btn("danger", "sm")}>
        {pending ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
        {partner ? "Shu hamkor arizalarini tozalash" : "Arizalarni tozalash"}
      </button>
    </span>
  );
}
