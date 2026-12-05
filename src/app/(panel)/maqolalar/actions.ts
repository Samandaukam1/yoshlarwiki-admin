"use server";
import { revalidatePath } from "next/cache";
import { canWrite, requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { cleanRichText, cleanText } from "@/lib/ai/text";
import type { CmsResult } from "../nomzodlar/types";
export async function moderateArticle(
  _prev: CmsResult,
  fd: FormData,
): Promise<CmsResult> {
  const admin = await requireAdmin();
  if (!canWrite(admin)) return { status: "error", message: "Ruxsat yoʻq." };
  const id = Number(fd.get("id")),
    status = String(fd.get("status"));
  if (
    !Number.isSafeInteger(id) ||
    id < 1 ||
    !["pending", "published", "rejected", "archived", "deleted"].includes(
      status,
    )
  )
    return { status: "error", message: "Maqola yoki holat notoʻgʻri." };
  const db = createAdminClient();
  const { data: old } = await db
    .from("articles")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (!old) return { status: "error", message: "Maqola topilmadi." };
  if (status === "deleted") {
    const { error } = await db.from("articles").delete().eq("id", id);
    revalidatePath("/maqolalar");
    return {
      status: error ? "error" : "success",
      message: error
        ? "Oʻchirilmadi."
        : "Maqola oʻchirildi. ID qayta ishlatilmaydi.",
    };
  }
  const title = cleanText(String(fd.get("title") ?? "")),
    summary = cleanText(String(fd.get("summary") ?? "")),
    body = cleanRichText(String(fd.get("body") ?? "")),
    reason = String(fd.get("reason") ?? "").trim(),
    image = String(fd.get("image_url") ?? "");
  if (
    title.length < 3 ||
    title.length > 250 ||
    body.length < 20 ||
    body.length > 100000 ||
    summary.length > 1500
  )
    return { status: "error", message: "Matn uzunligini tekshiring." };
  if (status === "rejected" && !reason)
    return { status: "error", message: "Rad etish sababini yozing." };
  if (image && !/^https:\/\//i.test(image))
    return { status: "error", message: "Rasm uchun HTTPS havola kerak." };
  const { error } = await db.rpc("admin_moderate_article", {
    p_id: id,
    p_patch: {
      title,
      summary,
      body,
      image_url: image,
      status,
      rejection_reason: reason,
    },
  });
  if (error)
    return {
      status: "error",
      message: "Maqola va bildirishnoma saqlanmadi. Avvalgi holat saqlandi.",
    };
  revalidatePath("/maqolalar");
  revalidatePath(`/maqolalar/${id}`);
  return { status: "success", message: "Maqola saqlandi." };
}

export async function articleImageUpload(mime: string, size: number) {
  const admin = await requireAdmin();
  if (!canWrite(admin)) return { ok: false as const, message: "Ruxsat yoʻq." };
  if (
    !["image/png", "image/jpeg"].includes(mime) ||
    size < 1 ||
    size > 8 * 1024 * 1024
  )
    return { ok: false as const, message: "PNG/JPG, 8 MB gacha." };
  const db = createAdminClient(),
    path = `articles/admin/${crypto.randomUUID()}.${mime === "image/png" ? "png" : "jpg"}`;
  const { data, error } = await db.storage
    .from("portraits")
    .createSignedUploadUrl(path);
  return error
    ? { ok: false as const, message: "Yuklashni boshlab boʻlmadi." }
    : {
        ok: true as const,
        path,
        uploadToken: data.token,
        url: db.storage.from("portraits").getPublicUrl(path).data.publicUrl,
      };
}
