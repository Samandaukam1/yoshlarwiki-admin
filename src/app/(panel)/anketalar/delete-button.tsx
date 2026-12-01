"use client";

import { Trash2 } from "lucide-react";
import { useState, useTransition } from "react";

import { deleteAnketa } from "./actions";

/** Ikki bosqichli o'chirish: "O'chirish" → "Ha, o'chirish". Nomzod profili o'chmaydi. */
export function DeleteAnketaButton({ id, name }: { id: string; name: string }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        aria-label={`${name} anketasini oʻchirish`}
        className="inline-flex h-8 items-center gap-1.5 rounded-[9px] px-2.5 text-[12.5px] font-medium text-ink-3 transition-colors hover:bg-danger-soft hover:text-danger"
      >
        <Trash2 className="size-4" strokeWidth={1.9} />
        <span className="hidden sm:inline">Oʻchirish</span>
      </button>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      {error ? <span className="text-[12px] text-danger">{error}</span> : null}
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await deleteAnketa(id);
            if (!res.ok) setError(res.message);
          })
        }
        className="inline-flex h-8 items-center rounded-[9px] bg-danger px-2.5 text-[12.5px] font-semibold text-white disabled:opacity-60"
      >
        {pending ? "Oʻchirilmoqda…" : "Ha, oʻchirish"}
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          setConfirming(false);
          setError(null);
        }}
        className="inline-flex h-8 items-center rounded-[9px] px-2 text-[12.5px] font-medium text-ink-3 hover:text-ink"
      >
        Bekor
      </button>
    </span>
  );
}
