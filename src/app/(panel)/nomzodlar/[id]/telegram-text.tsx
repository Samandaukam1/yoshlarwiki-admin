"use client";
import { useActionState } from "react";
import { saveTelegramText } from "../telegram-text-actions";
import { Card, CardTitle, btn, textareaClass } from "@/components/ui";
import { idleCms } from "../types";
export function TelegramText({ id, initial, disabled }: { id: string; initial: string; disabled: boolean }) {
 const [state, action, pending] = useActionState(saveTelegramText, idleCms);
 return <Card><CardTitle>Telegram post matni</CardTitle><form action={action} className="space-y-3">
 <input type="hidden" name="id" value={id} />
 <p className="text-xs text-ink-3">Profil havolasi, sarlavha va kanal havolalari avtomatik qoʻshiladi. Boʻsh qoldirsangiz matn profil maʼlumotlaridan tuziladi.</p>
 <textarea name="text" aria-label="Telegram post matni" defaultValue={initial} rows={10} disabled={disabled || pending} className={textareaClass} />
 {state.message ? <p role={state.status === "success" ? "status" : "alert"} className={state.status === "success" ? "text-success text-sm" : "text-danger text-sm"}>{state.message}</p> : null}
 <button className={btn("primary", "sm")} disabled={disabled || pending}>{pending ? "Saqlanmoqda…" : "Post matnini saqlash"}</button>
 </form></Card>;
}
