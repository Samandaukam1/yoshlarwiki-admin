import "server-only";

import { sendCandidatePost } from "./candidate-post";
import { createAdminClient } from "./supabase/admin";

/**
 * Nomzod profil rasmini almashtirish — admin paneldan ham, nomzod kabinetidan ham.
 * Rasm foni brauzerda kesiladi, bu yerga tayyor fayllar (Storage yo'li) keladi.
 */

const PHOTO_EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
const BUCKET = "portraits";

export type PhotoResult = {
  ok: boolean;
  message: string;
  photoUrl?: string;
  postImageUrl?: string | null;
  postUrl?: string | null;
};

export async function createCandidatePhotoUploadUrl(
  id: string,
  mime: string,
  size: number,
  variant: "portrait" | "white",
): Promise<{ ok: true; path: string; uploadToken: string } | { ok: false; message: string }> {
  const ext = PHOTO_EXT[mime];
  if (!ext) return { ok: false, message: "Faqat PNG yoki JPG rasm yuklang." };
  if (!Number.isFinite(size) || size <= 0 || size > 15 * 1024 * 1024) {
    return { ok: false, message: "Rasm hajmi 15 MB dan oshmasin." };
  }

  const db = createAdminClient();
  const { data: candidate } = await db.from("candidates").select("id").eq("id", id).maybeSingle();
  if (!candidate) return { ok: false, message: "Nomzod topilmadi." };

  const path = `candidate/${candidate.id}/${Date.now().toString(36)}-${variant === "white" ? "oq" : "portret"}.${ext}`;
  const { data, error } = await db.storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data) return { ok: false, message: "Yuklashni boshlab boʻlmadi." };
  return { ok: true, path: data.path, uploadToken: data.token };
}

export async function applyCandidatePhoto(id: string, path: string, whitePath: string | null): Promise<PhotoResult> {
  const prefix = `candidate/${id}/`;
  if (!path.startsWith(prefix) || (whitePath && !whitePath.startsWith(prefix))) {
    return { ok: false, message: "Notoʻgʻri fayl." };
  }

  const db = createAdminClient();
  const storage = db.storage.from(BUCKET);
  const { data: candidate } = await db.from("candidates").select("*").eq("id", id).maybeSingle();
  if (!candidate) return { ok: false, message: "Nomzod topilmadi." };

  const photoUrl = storage.getPublicUrl(path).data.publicUrl;
  const whiteUrl = whitePath ? storage.getPublicUrl(whitePath).data.publicUrl : null;
  const oldPortrait = candidate.portrait_url;

  const { error } = await db
    .from("candidates")
    .update({
      portrait_url: photoUrl,
      og_image_url: !candidate.og_image_url || candidate.og_image_url === oldPortrait ? photoUrl : candidate.og_image_url,
    })
    .eq("id", id);
  if (error) return { ok: false, message: "Rasm saqlanmadi." };

  // Anketadan kelgan bo'lsa — anketadagi rasm ham yangisiga (post shu rasmdan yasaladi).
  const { data: linked } = await db
    .from("anketalar")
    .select("id, photo_path, photo_white_url")
    .eq("candidate_id", id);
  if (linked?.length) {
    await db
      .from("anketalar")
      .update({ photo_url: photoUrl, photo_path: path, photo_white_url: whiteUrl })
      .eq("candidate_id", id);
  }

  // Eski rasmlarni o'chiramiz.
  const marker = `/object/public/${BUCKET}/`;
  const old = [
    oldPortrait?.split(marker)[1],
    ...(linked ?? []).flatMap((row) => [row.photo_path, row.photo_white_url?.split(marker)[1]]),
  ]
    .filter((x): x is string => !!x)
    .map((x) => decodeURIComponent(x))
    .filter((x) => x !== path && x !== whitePath);
  // Previous objects remain available for revisions and existing certificates.
  void old;

  // Kanaldagi post (bo'lsa) — rasm va matn avtomatik yangilanadi, havola o'zgarmaydi.
  let message = "Rasm almashtirildi, profil yangilandi.";
  let postImageUrl: string | null | undefined;
  let postUrl: string | null | undefined;
  if (candidate.status === "published" && candidate.post_url) {
    const post = await sendCandidatePost(id, { update: true });
    if (post.ok) {
      message = "Rasm almashtirildi: profil va Telegram post yangilandi.";
      postImageUrl = post.imageUrl;
      postUrl = post.url;
    } else {
      message = `Rasm almashtirildi, profil yangilandi. Post yangilanmadi: ${post.message}`;
    }
  }

  return { ok: true, message, photoUrl, postImageUrl, postUrl };
}
