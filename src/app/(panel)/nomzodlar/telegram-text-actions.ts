"use server";
import { revalidatePath } from "next/cache";
import { canWrite, requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { anketaForCandidate, sendCandidatePost } from "@/lib/candidate-post";
import { buildCaption } from "@/lib/channel-post";
import { getBotSettings } from "@/lib/telegram";
import type { CmsResult } from "./types";
export async function saveTelegramText(_prev: CmsResult, fd: FormData): Promise<CmsResult> {
 const admin = await requireAdmin();
 if (!canWrite(admin)) return { status: "error", message: "Sizda ruxsat yoʻq." };
 const id = String(fd.get("id") ?? "");
 const text = String(fd.get("text") ?? "").trim();
 if (!/^[0-9a-f-]{36}$/i.test(id)) return { status: "error", message: "Nomzod notoʻgʻri." };
 const db = createAdminClient();
 const found = await anketaForCandidate(db, id);
 if ("error" in found) return { status: "error", message: found.error ?? "Nomzod topilmadi." };
 const settings = await getBotSettings();
 try { buildCaption(found.anketa, found.anketa.profile_url ?? "", {instagram:settings?.instagram_url,telegram:settings?.telegram_url,apply:settings?.apply_url}, text, !!text); }
 catch(error) { return {status:"error",message:error instanceof Error ? error.message : "Matn notoʻgʻri."}; }
 const key = `telegram_caption_${id}`;
 const { error } = text ? await db.from("site_settings").upsert({key,value:text,is_public:false,updated_by:admin.id}) : await db.from("site_settings").delete().eq("key",key);
 if(error) return {status:"error",message:"Post matni saqlanmadi."};
 revalidatePath(`/nomzodlar/${id}`);
 if(!found.anketa.post_url) return {status:"success",message:"Matn saqlandi. Kanalga yuborishda ishlatiladi."};
 try {
 const result=await sendCandidatePost(id,{update:true});
 return {status:result.ok ? "success" : "warning",message:result.ok ? "Matn saqlandi. Telegram’dagi eski post yangilandi." : `Matn saqlandi. ${result.message}`};
 } catch {return {status:"warning",message:"Matn saqlandi. Telegram bilan ulanishda xato. Qayta saqlab koʻring."};}
}
