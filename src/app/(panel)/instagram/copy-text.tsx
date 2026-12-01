"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

/** Nusxalash tugmali matn (redirect manzili, domen). */
export function CopyText({ text, inline = false }: { text: string; inline?: boolean }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // brauzer ruxsat bermasa — matnni qo'lda belgilab olish mumkin
    }
  };

  return (
    <span className={`${inline ? "inline-flex" : "mt-1.5 flex"} max-w-full items-center gap-1.5 align-middle`}>
      <code className="min-w-0 select-all break-all rounded-md bg-surface px-2 py-1 text-[12.5px] text-ink ring-1 ring-line">
        {text}
      </code>
      <button
        type="button"
        onClick={copy}
        aria-label="Nusxalash"
        className="grid size-7 shrink-0 place-items-center rounded-md text-ink-3 hover:bg-surface-hover hover:text-ink"
      >
        {copied ? <Check className="size-4 text-success" /> : <Copy className="size-4" />}
      </button>
    </span>
  );
}
