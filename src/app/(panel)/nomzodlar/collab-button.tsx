"use client";

import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, X } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";

import { instagramCollabAction } from "./actions";
import { InstagramIcon } from "@/components/social-icons";
import { btn, inputClass } from "@/components/ui";

/**
 * «Collab» — nomzod nikini kiritib postni Instagramga joylash.
 * Nik bo'sh qolsa — collabsiz joylanadi.
 */
export function CollabButton({
  id,
  name,
  defaultNick,
  postedUrl,
  postedCollab,
  connected,
  published,
}: {
  id: string;
  name: string;
  defaultNick: string | null;
  postedUrl: string | null;
  postedCollab: string | null;
  connected: boolean;
  published: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [nick, setNick] = useState((defaultNick ?? "").replace(/^@/, ""));
  const [result, setResult] = useState<{ ok: boolean; message: string; url?: string | null } | null>(null);
  const [pending, start] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !pending) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, pending]);

  const disabled = !connected || !published;
  const title = !connected
    ? "Avval Instagram boʻlimida akkauntni ulang"
    : !published
      ? "Faqat saytda nashr etilgan profil joylanadi"
      : postedUrl
        ? "Instagramga qayta joylash"
        : "Instagramga joylash (collab)";

  const submit = () =>
    start(async () => {
      setResult(null);
      try {
        const res = await instagramCollabAction(id, nick);
        setResult(res.ok ? { ok: true, message: res.message, url: res.url } : { ok: false, message: res.message });
        if (res.ok) router.refresh();
      } catch {
        setResult({ ok: false, message: "Server javob bermadi. Qayta urinib koʻring." });
      }
    });

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setResult(null);
          setOpen(true);
        }}
        disabled={disabled}
        title={title}
        className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[9px] border px-2.5 text-[12.5px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
          postedUrl
            ? "border-success/40 bg-success-soft text-success"
            : "border-line bg-surface text-ink-2 hover:border-accent hover:text-accent-text"
        }`}
      >
        <InstagramIcon className="size-4" />
        Collab
        {postedUrl ? <CheckCircle2 className="size-3.5" /> : null}
      </button>

      {open ? (
        <div className="fixed inset-0 z-[60] grid place-items-center p-4">
          <button
            type="button"
            aria-label="Yopish"
            onClick={() => !pending && setOpen(false)}
            className="absolute inset-0 cursor-default bg-ink/40"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Instagramga joylash"
            className="relative w-full max-w-[440px] rounded-card border border-line bg-surface p-5 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="flex items-center gap-2 text-[16px] font-bold text-ink">
                  <InstagramIcon className="size-5" /> Instagramga joylash
                </h2>
                <p className="mt-0.5 truncate text-[13px] text-ink-2">{name}</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                disabled={pending}
                aria-label="Yopish"
                className="grid size-8 place-items-center rounded-[9px] text-ink-3 hover:bg-surface-hover hover:text-ink"
              >
                <X className="size-4" />
              </button>
            </div>

            {postedUrl ? (
              <p className="mt-3 rounded-[10px] bg-success-soft px-3 py-2 text-[12.5px] text-success">
                Avval joylangan{postedCollab ? ` (collab: @${postedCollab})` : ""}.{" "}
                <a href={postedUrl} target="_blank" rel="noopener noreferrer" className="font-semibold underline">
                  Postni ochish
                </a>
                . Yana bossangiz — yangi post chiqadi.
              </p>
            ) : null}

            <form
              className="mt-4"
              onSubmit={(e) => {
                e.preventDefault();
                if (!pending) submit();
              }}
            >
              <label htmlFor={`collab-${id}`} className="text-[13px] font-semibold text-ink">
                Nomzodning Instagram niki
              </label>
              <div className="relative mt-1.5">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[14px] text-ink-3">@</span>
                <input
                  ref={inputRef}
                  id={`collab-${id}`}
                  value={nick}
                  onChange={(e) => setNick(e.target.value.replace(/^@+/, ""))}
                  disabled={pending}
                  placeholder="aziz_karimov"
                  autoComplete="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  className={`${inputClass} pl-8`}
                />
              </div>
              <p className="mt-1.5 text-[12px] leading-relaxed text-ink-3">
                Boʻsh qoldirsangiz — post collabsiz, faqat sizning sahifangizga chiqadi. Rasm va matn Telegram postdagi
                bilan bir xil boʻladi.
              </p>

              {result ? (
                <p
                  className={`mt-3 rounded-[10px] px-3 py-2 text-[12.5px] ${
                    result.ok ? "bg-success-soft text-success" : "bg-danger-soft text-danger"
                  }`}
                >
                  {result.message}{" "}
                  {result.ok && result.url ? (
                    <a href={result.url} target="_blank" rel="noopener noreferrer" className="font-semibold underline">
                      Postni ochish
                    </a>
                  ) : null}
                </p>
              ) : null}

              <div className="mt-4 flex justify-end gap-2">
                <button type="button" onClick={() => setOpen(false)} disabled={pending} className={btn("ghost", "sm")}>
                  {result?.ok ? "Yopish" : "Bekor"}
                </button>
                {!result?.ok ? (
                  <button type="submit" disabled={pending} className={btn("primary", "sm")}>
                    {pending ? <Loader2 className="size-4 animate-spin" /> : <InstagramIcon className="size-4" />}
                    {pending ? "Joylanmoqda…" : nick.trim() ? "Collab bilan joylash" : "Collabsiz joylash"}
                  </button>
                ) : null}
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
