import { requireAdmin, canWrite } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { Scanner } from "./scanner";
export const dynamic = "force-dynamic";
export default async function Errors() {
  const admin = await requireAdmin();
  return (
    <>
      <PageHeader
        title="Xatoliklar"
        description="Mavjud matnlarni tekshirish. Tuzatishdan oldin asl nusxa saqlanadi."
      />
      <div className="mt-6">
        {canWrite(admin) ? <Scanner /> : <p>Ruxsat yoʻq.</p>}
      </div>
    </>
  );
}
