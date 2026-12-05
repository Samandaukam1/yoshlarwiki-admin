import "server-only";
import { createAdminClient } from "./supabase/admin";
import { cleanRichText, cleanText } from "./ai/text";
import {
  hashPassword,
  validatePassword,
  endAllSessions,
  type CandidateAccount,
} from "./candidate-account";
import sharp from "sharp";
import { SUPABASE_URL } from "./config";

const uuid = (v: unknown) =>
  typeof v === "string" && /^[a-f0-9-]{36}$/i.test(v);
const idOf = (v: unknown) => {
  const n = Number(v);
  return Number.isSafeInteger(n) && n > 0 ? n : 0;
};
export async function activeVip(memberId: string) {
  const { data, error } = await createAdminClient()
    .from("candidates")
    .select("is_vip,vip_until,last_self_edit_at")
    .eq("id", memberId)
    .single();
  if (error) throw new Error("Profilni tekshirib boʻlmadi.");
  return {
    active:
      !!data.is_vip &&
      !!data.vip_until &&
      Date.parse(data.vip_until) > Date.now(),
    profile: data,
  };
}
export async function adminContact() {
  const { data } = await createAdminClient()
    .from("site_settings")
    .select("value")
    .eq("key", "contacts")
    .maybeSingle();
  const value =
    (data?.value as { telegram?: string } | null)?.telegram?.trim() || "";
  return /^https:\/\/(?:t\.me|telegram\.me)\//i.test(value)
    ? value
    : /^@?[A-Za-z][A-Za-z0-9_]{4,31}$/.test(value)
      ? `https://t.me/${value.replace(/^@/, "")}`
      : null;
}
export async function communityAction(
  account: CandidateAccount,
  body: Record<string, unknown>,
) {
  const db = createAdminClient(),
    memberId = account.candidate_id;
  switch (body.action) {
    case "dashboard": {
      const [
        { data: profile },
        { data: articles },
        { data: notifications },
        { data: likes },
        { data: certificates },
        contact,
      ] = await Promise.all([
        db
          .from("candidates")
          .select(
            "id,full_name,slug,portrait_url,post_image_url,view_count,is_vip,vip_until,vip_started_at,last_self_edit_at",
          )
          .eq("id", memberId)
          .single(),
        db
          .from("articles")
          .select("*")
          .eq("author_id", memberId)
          .order("created_at", { ascending: false }),
        db
          .from("member_notifications")
          .select("*")
          .eq("member_id", memberId)
          .order("created_at", { ascending: false })
          .limit(100),
        db
          .from("member_likes")
          .select("profile_id,article_id")
          .eq("member_id", memberId),
        db
          .from("certificates")
          .select("code,type,is_revoked")
          .eq("candidate_id", memberId)
          .eq("is_revoked", false),
        adminContact(),
      ]);
      if (
        !profile ||
        articles === null ||
        notifications === null ||
        likes === null ||
        certificates === null
      )
        return {
          ok: false,
          message:
            "Kabinet maʼlumotlarini toʻliq yuklab boʻlmadi. Qayta urinib koʻring.",
        };
      const [{ count: likeCount }, { count: rank }, favorites, articleMetrics] =
        await Promise.all([
          db
            .from("member_likes")
            .select("id", { count: "exact", head: true })
            .eq("profile_id", memberId),
          db
            .from("candidates")
            .select("id", { count: "exact", head: true })
            .eq("status", "published")
            .gt("view_count", profile.view_count),
          Promise.all([
            (likes ?? []).filter((x) => x.profile_id).length
              ? db
                  .from("candidates")
                  .select("id,slug,full_name")
                  .in(
                    "id",
                    (likes ?? []).flatMap((x) =>
                      x.profile_id ? [x.profile_id] : [],
                    ),
                  )
                  .eq("status", "published")
              : Promise.resolve({ data: [] }),
            (likes ?? []).filter((x) => x.article_id).length
              ? db
                  .from("articles")
                  .select("id,title")
                  .in(
                    "id",
                    (likes ?? []).flatMap((x) =>
                      x.article_id ? [x.article_id] : [],
                    ),
                  )
                  .eq("status", "published")
              : Promise.resolve({ data: [] }),
          ]),
          (articles ?? []).length
            ? db
                .from("member_likes")
                .select("article_id")
                .in(
                  "article_id",
                  (articles ?? []).map((a) => a.id),
                )
            : Promise.resolve({ data: [] }),
        ]);
      if (
        likeCount === null ||
        rank === null ||
        favorites.some((result) => result.data === null) ||
        articleMetrics.data === null
      )
        return {
          ok: false,
          message: "Statistikalarni yuklab boʻlmadi. Qayta urinib koʻring.",
        };
      return {
        ok: true,
        data: {
          profile,
          articles: (articles ?? []).map((a) => ({
            ...a,
            like_count: (articleMetrics.data ?? []).filter(
              (l) => l.article_id === a.id,
            ).length,
          })),
          notifications: notifications ?? [],
          favorites: {
            profiles: favorites[0].data ?? [],
            articles: favorites[1].data ?? [],
          },
          certificates: certificates ?? [],
          account: {
            login: account.login,
            phone:account.phone,
            started_at: account.membership_started_at,
            expires_at: account.expires_at,
          },
          contact,
          stats: {
            likes: likeCount ?? 0,
            rank: (rank ?? 0) + 1,
            articles: (articles ?? []).filter((a) => a.status === "published")
              .length,
          },
        },
      };
    }
    case "like": {
      if (body.target !== "profile" && body.target !== "article")
        return { ok: false, message: "Notoʻgʻri obyekt." };
      if (
        (body.target === "profile" && !uuid(body.id)) ||
        (body.target === "article" && !idOf(body.id))
      )
        return { ok: false, message: "Notoʻgʻri ID." };
      const { data, error } = await db.rpc("member_toggle_like", {
        p_member: memberId,
        ...(body.target === "profile"
          ? { p_profile: String(body.id) }
          : { p_article: idOf(body.id) }),
      });
      return error
        ? { ok: false, message: error.message }
        : { ok: true, ...(data as object) };
    }
    case "notification-read": {
      let query = db
        .from("member_notifications")
        .update({ read_at: new Date().toISOString() })
        .eq("member_id", memberId);
      if (body.id) query = query.eq("id", idOf(body.id));
      const { error } = await query;
      return {
        ok: !error,
        message: error ? "Saqlanmadi." : "Oʻqilgan deb belgilandi.",
      };
    }
    case "article-submit": {
      if (!(await activeVip(memberId)).active)
        return {
          ok: false,
          message: "Maqola yuborish faqat faol VIP aʼzolar uchun.",
        };
      const title = cleanText(String(body.title ?? "")),
        summary = cleanText(String(body.summary ?? "")),
        content = cleanRichText(String(body.content ?? ""));
      if (
        title.length < 3 ||
        title.length > 250 ||
        summary.length > 1500 ||
        content.length < 20 ||
        content.length > 100000
      )
        return {
          ok: false,
          message: "Sarlavha 3–250, matn 20–100000 belgidan iborat boʻlsin.",
        };
      const image = String(body.image_url ?? "");
      const prefix = `${SUPABASE_URL}/storage/v1/object/public/portraits/articles/${memberId}/`;
      if (!image.startsWith(prefix))
        return { ok: false, message: "Maqola uchun PNG/JPG rasm yuklang." };
      const path = image.slice(
        `${SUPABASE_URL}/storage/v1/object/public/portraits/`.length,
      );
      const { data: uploaded, error: downloadError } = await db.storage
        .from("portraits")
        .download(path);
      if (downloadError || !uploaded || uploaded.size > 8 * 1024 * 1024)
        return { ok: false, message: "Rasm yuklanmagan yoki 8 MB dan katta." };
      try {
        const metadata = await sharp(
          Buffer.from(await uploaded.arrayBuffer()),
          { limitInputPixels: 40_000_000 },
        ).metadata();
        if (!["png", "jpeg"].includes(metadata.format || ""))
          return { ok: false, message: "Haqiqiy PNG/JPG rasm tanlang." };
      } catch {
        return { ok: false, message: "Rasm fayli buzilgan yoki qoʻllanmaydi." };
      }
      const { data: author } = await db
        .from("candidates")
        .select("full_name,portrait_url,slug")
        .eq("id", memberId)
        .single();
      if (!author) return { ok: false, message: "Muallif topilmadi." };
      const { data, error } = await db
        .from("articles")
        .insert({
          author_id: memberId,
          author_name: author.full_name,
          author_portrait_url: author.portrait_url,
          author_slug: author.slug,
          title,
          summary,
          body: content,
          image_url: image,
          status: "pending",
        })
        .select("id")
        .single();
      return error
        ? { ok: false, message: "Maqola yuborilmadi. Qayta urinib koʻring." }
        : {
            ok: true,
            id: data.id,
            message:
              "Maqola tekshirildi va administrator tasdigʻiga yuborildi.",
          };
    }
    case "article-upload": {
      if (!(await activeVip(memberId)).active)
        return { ok: false, message: "Faqat VIP aʼzolar uchun." };
      const mime = String(body.mime ?? ""),
        size = Number(body.size);
      if (
        !["image/png", "image/jpeg"].includes(mime) ||
        !Number.isFinite(size) ||
        size < 1 ||
        size > 8 * 1024 * 1024
      )
        return { ok: false, message: "PNG/JPG, 8 MB gacha rasm tanlang." };
      const path = `articles/${memberId}/${crypto.randomUUID()}.${mime === "image/png" ? "png" : "jpg"}`;
      const { data, error } = await db.storage
        .from("portraits")
        .createSignedUploadUrl(path);
      return error
        ? { ok: false, message: "Yuklashni boshlab boʻlmadi." }
        : {
            ok: true,
            path,
            uploadToken: data.token,
            url: db.storage.from("portraits").getPublicUrl(path).data.publicUrl,
          };
    }
    case "account-settings": {
      const { verifyCurrentPassword } = await import("./candidate-account");
      if (
        !(await verifyCurrentPassword(
          String(body.current_password ?? ""),
          account.password_hash,
        ))
      )
        return { ok: false, message: "Hozirgi parol notoʻgʻri." };
      const password = String(body.password ?? ""),
        phone = String(body.phone ?? "");
      if (password) {
        const error = validatePassword(password);
        if (error) return { ok: false, message: error };
      }
      if (phone && !/^\+?[\d\s-]{9,20}$/.test(phone))
        return { ok: false, message: "Telefon raqami notoʻgʻri." };
      if (password) {
        const { error } = await db
          .from("candidate_accounts")
          .update({
            password_hash: await hashPassword(password),
            password_enc: "",
          })
          .eq("id", account.id);
        if (error) return { ok: false, message: "Parol yangilanmadi." };
        await endAllSessions(account.id);
      }
      if (phone) {
        const { error } = await db
          .from("candidate_accounts")
          .update({ phone })
          .eq("id", account.id);
        if (error) return { ok: false, message: "Telefon yangilanmadi." };
      }
      return {
        ok: true,
        message: password
          ? "Parol yangilandi. Qayta kiring."
          : "Telefon yangilandi.",
        reauth: !!password,
      };
    }
    default:
      return null;
  }
}
