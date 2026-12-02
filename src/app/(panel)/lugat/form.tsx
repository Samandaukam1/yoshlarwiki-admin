"use client";
import { useActionState } from "react";
import { saveDictionary } from "./actions";
import { idleCms } from "../nomzodlar/types";
import { btn,textareaClass } from "@/components/ui";
import type { DictionaryRules } from "@/lib/uz-typos";
export function DictionaryForm({rules,disabled}:{rules:DictionaryRules;disabled:boolean}) {
 const [state,action,pending]=useActionState(saveDictionary,idleCms);
 return <form action={action} className="space-y-5"><label className="block">Toʻgʻri soʻzlar — har qatorga bitta soʻz<textarea name="words" rows={12} defaultValue={rules.words.join("\n")} disabled={disabled || pending} className={textareaClass}/></label><label className="block">Aniq tuzatishlar — xato=toʻgʻri<textarea name="corrections" rows={10} placeholder="univesritet=universitet" defaultValue={Object.entries(rules.corrections).map(([a,b])=>`${a}=${b}`).join("\n")} disabled={disabled || pending} className={textareaClass}/></label><button disabled={disabled || pending} className={btn("primary")}>{pending ? "Saqlanmoqda…" : "Saqlash"}</button>{state.message && <p role={state.status === "error" ? "alert" : "status"}>{state.message}</p>}</form>;
}
