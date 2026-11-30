"use client";

import Link from "next/link";
import { Loader2, MessageSquarePlus, Trash2, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useId, useTransition } from "react";

import { addPartnerNote, convertPartnerApplication, deletePartnerApplication, updatePartnerStatus } from "../actions";
import { Feedback } from "../../feedback";
import { idleHamkor } from "../../types";
import { btn, textareaClass } from "@/components/ui";
import { APPLICATION_STATUSES, STATUS_LABELS, type ApplicationStatus } from "@/lib/constants";

export function PartnerStatusSwitcher({ id, current, disabled }: { id: string; current: ApplicationStatus; disabled: boolean }) {
  const [state, formAction, pending] = useActionState(updatePartnerStatus, idleHamkor);
  return (
    <form action={formAction}>
      <input type="hidden" name="id" value={id} />
      <div className="flex flex-wrap gap-2">
        {APPLICATION_STATUSES.map((status) => {
          const active = status === current;
          return (
            <button
              key={status}
              type="submit"
              name="status"
              value={status}
              disabled={disabled || pending || active}
              className={`inline-flex h-9 items-center rounded-[10px] border px-3.5 text-[13px] font-medium transition-colors disabled:cursor-not-allowed ${
                active
                  ? "border-accent bg-accent-soft text-accent-soft-fg"
                  : "border-line bg-surface text-ink-2 hover:border-line-strong hover:bg-surface-hover hover:text-ink disabled:opacity-50"
              }`}
            >
              {pending && !active ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : null}
              {STATUS_LABELS[status]}
            </button>
          );
        })}
      </div>
      <Feedback state={state} />
    </form>
  );
}

export function PartnerNoteForm({ id, disabled }: { id: string; disabled: boolean }) {
  const [state, formAction, pending] = useActionState(addPartnerNote, idleHamkor);
  const fieldId = useId();
  return (
    <form action={formAction} key={state.status === "success" ? state.message : "form"}>
      <input type="hidden" name="id" value={id} />
      <label htmlFor={fieldId} className="sr-only">
        Ichki izoh
      </label>
      <textarea
        id={fieldId}
        name="body"
        rows={3}
        required
        disabled={disabled}
        placeholder="Ichki izoh qoldiring — bu matn faqat adminlarga koʻrinadi."
        className={textareaClass}
      />
      <div className="mt-3">
        <button type="submit" disabled={disabled || pending} className={btn("secondary", "sm")}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : <MessageSquarePlus className="size-4" strokeWidth={1.9} />}
          {pending ? "Saqlanmoqda…" : "Izoh qoʻshish"}
        </button>
      </div>
      <Feedback state={state} />
    </form>
  );
}

export function PartnerConvertButton({ id, disabled, convertedId }: { id: string; disabled: boolean; convertedId: string | null }) {
  const [state, formAction, pending] = useActionState(convertPartnerApplication, idleHamkor);
  const candidateId = state.candidateId ?? convertedId;

  if (candidateId) {
    return (
      <div>
        <p className="text-[13px] text-ink-2">Ushbu ariza asosida nomzod qoralamasi yaratilgan.</p>
        <Link href={`/nomzodlar/${candidateId}`} className={btn("secondary", "sm", "mt-3")}>
          Nomzodni ochish
        </Link>
        <Feedback state={state} />
      </div>
    );
  }

  return (
    <form action={formAction}>
      <input type="hidden" name="id" value={id} />
      <p className="text-[13px] leading-relaxed text-ink-2">
        Ariza asosida nomzod qoralamasi yaratiladi. Asl ariza oʻchirilmaydi — u nomzodga bogʻlanadi.
      </p>
      <button type="submit" disabled={disabled || pending} className={btn("primary", "sm", "mt-3")}>
        {pending ? <Loader2 className="size-4 animate-spin" /> : <UserPlus className="size-4" strokeWidth={1.9} />}
        {pending ? "Yaratilmoqda…" : "Nomzodga aylantirish"}
      </button>
      <Feedback state={state} />
    </form>
  );
}

export function DeletePartnerApplication({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        if (!window.confirm("Bu ariza butunlay oʻchirilsinmi?")) return;
        start(async () => {
          const res = await deletePartnerApplication(id);
          if (res.ok) router.push("/hamkorlar/arizalar");
        });
      }}
      className={btn("danger", "sm")}
    >
      {pending ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
      Arizani oʻchirish
    </button>
  );
}
