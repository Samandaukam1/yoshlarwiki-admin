"use client";

import { Loader2, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { clearAllApplications } from "./actions";
import { btn } from "@/components/ui";

/** «Hammasini tozalash» — barcha arizalar bir bosishda (tasdiqlash bilan) o'chiriladi. */
export function ClearAllApplications({ total }: { total: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState("");

  const run = () => {
    if (!window.confirm(`Barcha arizalar (${total} ta) butunlay oʻchirilsinmi? Buni ortga qaytarib boʻlmaydi.`)) return;
    start(async () => {
      const res = await clearAllApplications();
      setMessage(res.message);
      router.refresh();
    });
  };

  return (
    <span className="inline-flex items-center gap-2">
      {message ? <span className="text-[12.5px] text-ink-2">{message}</span> : null}
      <button type="button" onClick={run} disabled={pending || total === 0} className={btn("danger", "sm")}>
        {pending ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
        Hammasini tozalash
      </button>
    </span>
  );
}
