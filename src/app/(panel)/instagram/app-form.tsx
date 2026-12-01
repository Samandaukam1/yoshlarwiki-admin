"use client";

import { Eye, EyeOff, Loader2, Save } from "lucide-react";
import { useActionState, useState } from "react";

import { saveMetaAppAction, type AppFormState } from "./actions";
import { btn, Field, inputClass } from "@/components/ui";

const INITIAL: AppFormState = { status: "idle", message: "" };

/** Meta ilova kalitlari — shu yerda bir marta kiritiladi. */
export function MetaAppForm({ appId, hasSecret }: { appId: string | null; hasSecret: boolean }) {
  const [state, action, pending] = useActionState(saveMetaAppAction, INITIAL);
  const [show, setShow] = useState(false);

  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="App ID" htmlFor="meta-app-id">
          <input
            id="meta-app-id"
            name="app_id"
            required
            inputMode="numeric"
            autoComplete="off"
            defaultValue={appId ?? ""}
            placeholder="1234567890123456"
            className={inputClass}
          />
        </Field>
        <Field label="App Secret" htmlFor="meta-app-secret">
          <div className="relative">
            <input
              id="meta-app-secret"
              name="app_secret"
              type={show ? "text" : "password"}
              autoComplete="off"
              spellCheck={false}
              placeholder={hasSecret ? "•••••••• saqlangan (oʻzgartirish uchun yangisini yozing)" : "32 belgili maxfiy kalit"}
              className={`${inputClass} pr-11`}
            />
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              aria-label={show ? "Yashirish" : "Koʻrsatish"}
              className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-md text-ink-3 hover:text-ink"
            >
              {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </Field>
      </div>

      {state.message ? (
        <p
          className={`rounded-[10px] px-3 py-2 text-[13px] font-medium ${
            state.status === "success" ? "bg-success-soft text-success" : "bg-danger-soft text-danger"
          }`}
        >
          {state.message}
        </p>
      ) : null}

      <button type="submit" disabled={pending} className={btn("primary", "md")}>
        {pending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
        {pending ? "Tekshirilmoqda…" : "Saqlash"}
      </button>
    </form>
  );
}
