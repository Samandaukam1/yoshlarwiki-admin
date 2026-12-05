import { communityAction, activeVip } from "@/lib/community";
import { createAdminClient } from "@/lib/supabase/admin";
import { NextResponse, type NextRequest } from "next/server";

import { accountFromToken, loginCandidate, logoutCandidate } from "@/lib/candidate-account";
import { applyCandidatePhoto, createCandidatePhotoUploadUrl } from "@/lib/candidate-photo";
import { loadKabinet, saveKabinet, saveKabinetTheme } from "@/lib/kabinet";

/**
 * Nomzod kabineti API (yoshlarwiki.uz serveri chaqiradi).
 *
 * POST { action: "login", login, password }            → { ok, token, expiresAt }
 * POST { action: "me" }                                 → { ok, data }
 * POST { action: "save", profile }                      → { ok, message }
 * POST { action: "theme", theme }                       → { ok, message }   (faqat VIP)
 * POST { action: "photo-upload", mime, size, variant }  → { ok, path, uploadToken }
 * POST { action: "photo-confirm", path, whitePath }     → { ok, message, photoUrl }
 * POST { action: "logout" }
 *
 * Sessiya tokeni: `Authorization: Bearer <token>`. Har so'rovda hisob qaytadan
 * tekshiriladi — muddati tugagan (muzlatilgan) hisob hech narsa qila olmaydi,
 * va har kim faqat o'z profiliga kiradi (candidate_id tokendan olinadi).
 */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

const UNAUTHORIZED = { ok: false, message: "Sessiya tugagan. Qaytadan kiring.", auth: false };

export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return json({ ok: false, message: "Notoʻgʻri soʻrov." }, 400);
  }

  const action = String(body.action ?? "");
  const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();

  try {
    if (action === "login") {
      const res = await loginCandidate(String(body.login ?? ""), String(body.password ?? ""));
      return json(res);
    }

    if (action === "logout") {
      await logoutCandidate(token);
      return json({ ok: true });
    }

    const account = await accountFromToken(token);
    if (!account) return json(UNAUTHORIZED, 401);

    const community=await communityAction(account,body);
    if(community) return json(community);
    if (["photo-upload", "photo-confirm"].includes(action)) {
      const vip=await activeVip(account.candidate_id);
      if(!vip.active || vip.profile.last_self_edit_at && Date.parse(vip.profile.last_self_edit_at)>Date.now()-30*86400000) return json({ok:false,message:"Profilni har 30 kunda bir marta faqat faol VIP aʼzo tahrirlay oladi."},403);
    }
    switch (action) {
      case "me": {
        const data = await loadKabinet(account.candidate_id, account.login, account.expires_at);
        return data ? json({ ok: true, data }) : json(UNAUTHORIZED, 401);
      }
      case "save":
        return json(await saveKabinet(account.candidate_id, body.profile));
      case "theme":
        return json(await saveKabinetTheme(account.candidate_id, body.theme, account.expires_at));
      case "photo-upload": {
        const variant = body.variant === "white" ? "white" : "portrait";
        return json(
          await createCandidatePhotoUploadUrl(account.candidate_id, String(body.mime ?? ""), Number(body.size), variant),
        );
      }
      case "photo-confirm": {
        const db=createAdminClient();
        const previous=(await activeVip(account.candidate_id)).profile.last_self_edit_at;
        const {data:claimed,error}=await db.rpc("member_claim_edit",{p_member:account.candidate_id});
        if(error||!claimed)return json({ok:false,message:"30 kunlik tahrirlash cheklovi yoki VIP holatini tekshiring."},403);
        try {
          const res=await applyCandidatePhoto(account.candidate_id,String(body.path??""),body.whitePath?String(body.whitePath):null);
          if(!res.ok)await db.from("candidates").update({last_self_edit_at:previous}).eq("id",account.candidate_id).eq("last_self_edit_at",claimed);
          return json(res);
        } catch(error) {
          // An ambiguous network failure may have saved the image; do not grant a second edit automatically.
          console.error("[photo-confirm]",error);return json({ok:false,message:"Rasm natijasini tasdiqlab boʻlmadi. Administratorga murojaat qiling."},500);
        }
      }
      default:
        return json({ ok: false, message: "Nomaʼlum amal." }, 400);
    }
  } catch (error) {
    console.error("[kabinet]", action, error);
    return json({ ok: false, message: "Serverda xatolik. Birozdan keyin qayta urinib koʻring." }, 500);
  }
}
