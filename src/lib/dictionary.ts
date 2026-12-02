import "server-only";
import { createAdminClient } from "./supabase/admin";
import type { DictionaryRules } from "./uz-typos";
export const DICTIONARY_KEY = "uzbek_dictionary";
export async function getDictionary(): Promise<DictionaryRules> {
 const {data,error} = await createAdminClient().from("site_settings").select("value").eq("key",DICTIONARY_KEY).maybeSingle();
 if(error) throw new Error("Imlo lugʻatini yuklab boʻlmadi. Qayta urinib koʻring.");
 const value = data?.value as unknown as Partial<DictionaryRules> | null;
 return {words:Array.isArray(value?.words) ? value.words : [],corrections:value?.corrections && typeof value.corrections === "object" ? value.corrections : {}};
}
