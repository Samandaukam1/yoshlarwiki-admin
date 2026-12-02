"use server";
import { revalidatePath } from "next/cache";
import { canWrite, requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { DICTIONARY_KEY } from "@/lib/dictionary";
import type { CmsResult } from "../nomzodlar/types";
function normalize(s:string) {return s.trim().toLowerCase().replace(/([og])['‘’`ʼ]/g,"$1ʻ").replace(/([a-z])['‘’`](?=[a-z])/g,"$1ʼ");}
export async function saveDictionary(_prev:CmsResult,fd:FormData):Promise<CmsResult> {
 const admin=await requireAdmin();
 if(!canWrite(admin)) return {status:"error",message:"Sizda ruxsat yoʻq."};
 const words=[...new Set(String(fd.get("words") || "").split(/\r?\n/).map(normalize).filter(Boolean))];
 const lines=String(fd.get("corrections") || "").split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 const corrections:Record<string,string>={};
 const valid=(s:string)=>/^[a-zʻʼ]{2,80}$/i.test(s);
 if(words.length+lines.length>2000 || words.some(w=>!valid(w))) return {status:"error",message:"Har qatorga bitta soʻz yozing (2–80 harf). Jami 2000 tagacha."};
 for(const line of lines) {const parts=line.split("=").map(normalize);if(parts.length!==2 || !parts.every(valid) || parts[0]===parts[1]) return {status:"error",message:`Tuzatish notoʻgʻri: ${line.slice(0,80)}. Namuna: univesritet=universitet`};corrections[parts[0]]=parts[1];}
 if(words.some(w=>corrections[w]) || Object.values(corrections).some(w=>corrections[w])) return {status:"error",message:"Bir soʻzga zid yoki zanjirli tuzatish kiritmang."};
 const {error}=await createAdminClient().from("site_settings").upsert({key:DICTIONARY_KEY,value:{words,corrections},is_public:false,updated_by:admin.id});
 if(error) return {status:"error",message:"Lugʻat saqlanmadi. Qayta urinib koʻring."};
 revalidatePath("/lugat");return {status:"success",message:"Lugʻat saqlandi. Keyingi yuborilgan anketalarda ishlaydi. Oldingi profillar oʻzgarmaydi."};
}
