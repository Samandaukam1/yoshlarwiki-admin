import "server-only";

import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

import { createAdminClient } from "./supabase/admin";
import type { Database } from "./supabase/database.types";

/** Existing member login/session system. Basic membership lasts one year.
 * Passwords are scrypt hashes; temporary passwords are shown only once.
 * Expired/frozen accounts cannot log in or use existing sessions.
 * VIP is independent and never extended implicitly by login.
 */

export type CandidateAccount = Database["public"]["Tables"]["candidate_accounts"]["Row"];

const scryptAsync = promisify(scrypt) as (pass: string, salt: Buffer, len: number) => Promise<Buffer>;

const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;
const SESSION_DAYS = 30;

export const TERM_MONTHS = [12] as const;
export type TermMonths = (typeof TERM_MONTHS)[number];

/* ------------------------------------------------------------------ */
/* Login / parol                                                      */
/* ------------------------------------------------------------------ */

/** Login: 3–32 belgi, lotin harflari, raqam, nuqta, _ va -. Katta-kichik harf farqlanmaydi. */
export function normalizeLogin(raw: string): string {
  return raw.trim().toLowerCase();
}

export function validateLogin(login: string): string | null {
  if (!/^[a-z0-9._-]{3,32}$/.test(login)) {
    return "Login 3–32 belgi boʻlsin: lotin harflari, raqam, nuqta, _ yoki -.";
  }
  return null;
}

export function validatePassword(password: string): string | null {
  if (password.length < 6) return "Parol kamida 6 belgi boʻlsin.";
  if (password.length > 64) return "Parol 64 belgidan oshmasin.";
  if (/\s/.test(password)) return "Parolda boʻsh joy boʻlmasin.";
  return null;
}

/** O'qilishi oson parol (chalkash belgilarsiz: 0/O, 1/l/I). */
export function generatePassword(length = 10): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < length; i += 1) out += alphabet[randomInt(alphabet.length)];
  return out;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, 64);
  return `scrypt$${salt.toString("base64")}$${key.toString("base64")}`;
}

export async function verifyCurrentPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, saltB64, keyB64] = stored.split("$");
  if (scheme !== "scrypt" || !saltB64 || !keyB64) return false;
  const expected = Buffer.from(keyB64, "base64");
  const actual = await scryptAsync(password, Buffer.from(saltB64, "base64"), expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/* ------------------------------------------------------------------ */
/* Muddat                                                             */
/* ------------------------------------------------------------------ */

export function isTerm(value: number): value is TermMonths {
  return (TERM_MONTHS as readonly number[]).includes(value);
}

/** `from` ga oylar qo'shadi (oy oxiri to'g'ri hisoblanadi: 31-yanvar + 1 oy = 28/29-fevral). */
export function addMonths(from: Date, months: number): Date {
  const d = new Date(from);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d;
}

export function isFrozen(account: Pick<CandidateAccount, "expires_at"> & {frozen_at?:string|null}): boolean {
  return !!account.frozen_at || new Date(account.expires_at).getTime() <= Date.now();
}

/* ------------------------------------------------------------------ */
/* Kirish va sessiya                                                  */
/* ------------------------------------------------------------------ */

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

export type LoginResult =
  | { ok: true; token: string; expiresAt: string }
  | { ok: false; message: string };

const WRONG = "Login yoki parol notoʻgʻri.";

export async function loginCandidate(rawLogin: string, password: string): Promise<LoginResult> {
  const login = normalizeLogin(rawLogin);
  if (!login || !password) return { ok: false, message: "Login va parolni kiriting." };
  if (login.length > 64 || password.length > 128) return { ok: false, message: WRONG };

  const db = createAdminClient();
  await db.rpc("membership_maintenance", {});
  const { data: account } = await db.from("candidate_accounts").select("*").eq("login", login).maybeSingle();

  if (!account) {
    // Login bor-yo'qligini vaqt bo'yicha ham bildirmaslik uchun xeshlaymiz.
    await hashPassword(password);
    return { ok: false, message: WRONG };
  }

  if (account.locked_until && new Date(account.locked_until).getTime() > Date.now()) {
    const minutes = Math.max(1, Math.ceil((new Date(account.locked_until).getTime() - Date.now()) / 60_000));
    return { ok: false, message: `Koʻp marta xato kiritildi. ${minutes} daqiqadan keyin qayta urinib koʻring.` };
  }

  if (!(await verifyCurrentPassword(password, account.password_hash))) {
    const attempts = account.failed_attempts + 1;
    const lock = attempts >= MAX_ATTEMPTS;
    await db
      .from("candidate_accounts")
      .update({
        failed_attempts: lock ? 0 : attempts,
        locked_until: lock ? new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString() : null,
      })
      .eq("id", account.id);
    return {
      ok: false,
      message: lock ? `Koʻp marta xato kiritildi. ${LOCK_MINUTES} daqiqadan keyin qayta urinib koʻring.` : WRONG,
    };
  }

  if (isFrozen(account)) {
    return { ok: false, message: "Hisobingiz muzlatildi! Aʼzolik muddatingiz tugagan. Hisobingizni qayta faollashtirish uchun administratorga murojaat qiling." };
  }

  const token = randomBytes(32).toString("base64url");
  const sessionEnd = Math.min(Date.now() + SESSION_DAYS * 86_400_000, new Date(account.expires_at).getTime());
  const expiresAt = new Date(sessionEnd).toISOString();

  const results=await Promise.all([
    db.from("candidate_sessions").insert({ token_hash: sha256(token), account_id: account.id, expires_at: expiresAt }),
    db
      .from("candidate_accounts")
      .update({ failed_attempts: 0, locked_until: null, last_login_at: new Date().toISOString() })
      .eq("id", account.id),
    db.from("candidate_sessions").delete().eq("account_id", account.id).lt("expires_at", new Date().toISOString()),

  ]);

  if(results.slice(0,2).some(result=>result.error))return {ok:false,message:"Sessiyani yaratib boʻlmadi. Qayta urinib koʻring."};

  return { ok: true, token, expiresAt };
}

/** Sessiya tokeni bo'yicha faol hisob. Muzlatilgan / eskirgan bo'lsa — null. */
export async function accountFromToken(token: string | null | undefined): Promise<CandidateAccount | null> {
  if (!token || token.length < 20 || token.length > 100) return null;
  const db = createAdminClient();
  await db.rpc("membership_maintenance", {});
  const { data: session } = await db
    .from("candidate_sessions")
    .select("account_id, expires_at")
    .eq("token_hash", sha256(token))
    .maybeSingle();
  if (!session || new Date(session.expires_at).getTime() <= Date.now()) return null;

  const { data: account } = await db.from("candidate_accounts").select("*").eq("id", session.account_id).maybeSingle();
  if (!account || isFrozen(account)) return null;
  return account;
}

export async function logoutCandidate(token: string | null | undefined): Promise<void> {
  if (!token) return;
  await createAdminClient().from("candidate_sessions").delete().eq("token_hash", sha256(token));
}

/** Login yoki parol o'zgarganda / muzlatilganda — barcha qurilmalardan chiqariladi. */
export async function endAllSessions(accountId: string): Promise<void> {
  await createAdminClient().from("candidate_sessions").delete().eq("account_id", accountId);
}
