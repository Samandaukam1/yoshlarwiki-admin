import { requireAdmin,canWrite } from "@/lib/auth";
import { getDictionary } from "@/lib/dictionary";
import { Card,PageHeader } from "@/components/ui";
import { DictionaryForm } from "./form";
export const dynamic="force-dynamic";
export default async function DictionaryPage() {
 const admin=await requireAdmin();const rules=await getDictionary();
 return <><PageHeader title="Lugʻat" description="Anketalardagi imlo tuzatishlarini boshqarish. Toʻgʻri soʻzlar oʻzgartirilmaydi. Shoira soʻzi asosiy lugʻatda mavjud."/><Card><DictionaryForm rules={rules} disabled={!canWrite(admin)}/></Card></>;
}
