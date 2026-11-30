"use client";

import { Check, Copy, ExternalLink, Link2, Loader2, Trash2, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useState, useTransition } from "react";

import { createPartner, deletePartner } from "./actions";
import { Feedback } from "../feedback";
import { idleHamkor } from "../types";
import { btn, Field, inputClass } from "@/components/ui";
import { slugify } from "@/lib/constants";
import { partnerSlugFromName, partnerUrlLabel } from "@/lib/partner-link";

/** Hamkor qo'shish: F.I.Sh yoziladi — havola jonli ko'rinadi. */
export function AddPartnerForm({ disabled }: { disabled: boolean }) {
  const [state, action, pending] = useActionState(createPartner, idleHamkor);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [touched, setTouched] = useState(false);
  const [lastOk, setLastOk] = useState(state);

  // Muvaffaqiyatli saqlangach forma tozalanadi.
  if (state !== lastOk) {
    setLastOk(state);
    if (state.status === "success") {
      setName("");
      setSlug("");
      setTouched(false);
    }
  }

  const effective = (touched ? slugify(slug) : partnerSlugFromName(name)) || "ism";

  return (
    <form action={action}>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Field label="Hamkor F.I.Sh" htmlFor="p_name">
          <input
            id="p_name"
            name="full_name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Masalan: Sanjar Aliyev"
            autoComplete="off"
            className={inputClass}
            required
            disabled={disabled}
          />
        </Field>
        <Field label="Havoladagi ism" htmlFor="p_slug">
          <input
            id="p_slug"
            name="slug"
            value={touched ? slug : partnerSlugFromName(name)}
            onChange={(e) => {
              setTouched(true);
              setSlug(e.target.value.toLowerCase());
            }}
            placeholder="sanjar"
            autoComplete="off"
            className={`${inputClass} font-mono text-[13.5px]`}
            disabled={disabled}
          />
        </Field>
      </div>

      <div className="mt-4 flex items-center gap-3 rounded-[12px] border border-dashed border-line-strong bg-surface-2 px-4 py-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-accent-soft text-accent-soft-fg">
          <Link2 className="size-[18px]" strokeWidth={1.9} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[11.5px] font-medium uppercase tracking-wider text-ink-3">Avtomatik havola</span>
          <span className="block truncate font-mono text-[13.5px] font-semibold text-ink">
            {partnerUrlLabel(effective).replace(/[^/]+$/, "")}
            <span className="text-accent-text">{effective}</span>
          </span>
        </span>
      </div>

      <button type="submit" disabled={pending || disabled} className={btn("primary", "md", "mt-4")}>
        {pending ? <Loader2 className="size-[18px] animate-spin" /> : <UserPlus className="size-[18px]" />}
        Hamkor qoʻshish
      </button>
      <Feedback state={state} />
    </form>
  );
}

/** Havolani nusxalash va ochish. */
export function PartnerLinkActions({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      window.prompt("Havolani nusxalang:", url);
    }
  };

  return (
    <span className="flex gap-1.5">
      <button type="button" onClick={copy} className={btn("secondary", "sm", "px-2.5")} aria-label="Havolani nusxalash" title="Nusxalash">
        {copied ? <Check className="size-4 text-success" strokeWidth={2.4} /> : <Copy className="size-4" />}
      </button>
      <a href={url} target="_blank" rel="noopener noreferrer" className={btn("secondary", "sm", "px-2.5")} aria-label="Havolani ochish" title="Ochish">
        <ExternalLink className="size-4" />
      </a>
    </span>
  );
}

/** Hamkorni o'chirish (tasdiqlash bilan). */
export function DeletePartnerButton({ id, name, total }: { id: string; name: string; total: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();

  const run = () => {
    const extra = total ? `\n\nUndan kelgan ${total} ta ariza ham butunlay oʻchiriladi.` : "";
    if (!window.confirm(`«${name}» hamkori oʻchirilsinmi? Havolasi ishlamay qoladi.${extra}\n\nBuni ortga qaytarib boʻlmaydi.`)) return;
    start(async () => {
      await deletePartner(id);
      router.refresh();
    });
  };

  return (
    <button type="button" onClick={run} disabled={pending} className={btn("danger", "sm")}>
      {pending ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
      Oʻchirish
    </button>
  );
}
