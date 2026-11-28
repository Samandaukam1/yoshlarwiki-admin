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
        const res = await applyCandidatePhoto(
          account.candidate_id,
          String(body.path ?? ""),
          body.whitePath ? String(body.whitePath) : null,
        );
        return json(res);
      }
      default:
        return json({ ok: false, message: "Nomaʼlum amal." }, 400);
    }
  } catch (error) {
    console.error("[kabinet]", action, error);
    return json({ ok: false, message: "Serverda xatolik. Birozdan keyin qayta urinib koʻring." }, 500);
  }
}
