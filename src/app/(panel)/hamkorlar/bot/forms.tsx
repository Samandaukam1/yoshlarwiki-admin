"use client";

import { Loader2, Plug, UserPlus } from "lucide-react";
import { useActionState } from "react";

import { addPartnerBotAdmin, connectPartnerBot } from "./actions";
import { Feedback } from "../feedback";
import { idleHamkor } from "../types";
import { btn, Field, inputClass } from "@/components/ui";

export function PartnerBotConnectForm({
  connected,
  username,
  disabled,
}: {
  connected: boolean;
  username: string | null;
  disabled: boolean;
}) {
  const [state, action, pending] = useActionState(connectPartnerBot, idleHamkor);

  return (
    <form action={action} className="grid gap-4">
      <Field label="Bot API token" hint="@BotFather → /mybots → API Token" htmlFor="hb_token">
        <input
          id="hb_token"
          name="bot_token"
          type="password"
          autoComplete="off"
          placeholder={connected ? "•••••••••• (yangilash uchun qayta kiriting)" : "123456789:AAH…"}
          className={`${inputClass} font-mono text-[13px]`}
          required
          disabled={disabled}
        />
      </Field>
      <Field label="Bot username" htmlFor="hb_username">
        <input
          id="hb_username"
          name="bot_username"
          defaultValue={username ? `@${username}` : ""}
          placeholder="@yoshlarwiki_hamkor_bot"
          className={inputClass}
          required
          disabled={disabled}
        />
      </Field>
      <div>
        <button type="submit" disabled={pending || disabled} className={btn("primary")}>
          {pending ? <Loader2 className="size-[18px] animate-spin" /> : <Plug className="size-[18px]" />}
          {connected ? "Qayta ulash" : "Botni ulash"}
        </button>
      </div>
      <Feedback state={state} />
    </form>
  );
}

export function PartnerBotAdminForm({
  partners,
  disabled,
}: {
  partners: { id: string; full_name: string }[];
  disabled: boolean;
}) {
  const [state, action, pending] = useActionState(addPartnerBotAdmin, idleHamkor);
  return (
    <form action={action} key={state.status === "success" ? state.message : "form"}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Ism" htmlFor="hba_name">
          <input id="hba_name" name="full_name" placeholder="Masalan: Jasur" className={inputClass} required disabled={disabled} />
        </Field>
        <Field label="Telegram ID" htmlFor="hba_id">
          <input
            id="hba_id"
            name="telegram_id"
            inputMode="numeric"
            placeholder="123456789"
            className={`${inputClass} tabular-nums`}
            required
            disabled={disabled}
          />
        </Field>
        <Field label="Qaysi arizalarni koʻradi" htmlFor="hba_partner" className="sm:col-span-2">
          <select id="hba_partner" name="partner_id" className={`${inputClass} appearance-none`} disabled={disabled} defaultValue="">
            <option value="">Barcha hamkorlar</option>
            {partners.map((p) => (
              <option key={p.id} value={p.id}>
                Faqat: {p.full_name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <button type="submit" disabled={pending || disabled} className={btn("primary", "md", "mt-4")}>
        {pending ? <Loader2 className="size-[18px] animate-spin" /> : <UserPlus className="size-[18px]" />}
        Qoʻshish
      </button>
      <Feedback state={state} />
    </form>
  );
}
