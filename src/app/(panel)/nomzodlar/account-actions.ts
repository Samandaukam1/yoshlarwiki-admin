"use server";

import { revalidatePath } from "next/cache";

import { canWrite, requireAdmin } from "@/lib/auth";
import {
  addMonths,
  decryptPassword,
  encryptPassword,
  endAllSessions,
  hashPassword,
  isFrozen,
  isTerm,
  normalizeLogin,
  validateLogin,
  validatePassword,
  type CandidateAccount,
} from "@/lib/candidate-account";
import { createAdminClient } from "@/lib/supabase/admin";

/** Admin paneldagi «Hisob» kartasi uchun ko'rinish (parol ochilgan holda). */
export type AccountView = {
  login: string;
  password: string | null;
  createdAt: string;
  expiresAt: string;
  lastLoginAt: string | null;
};

export type AccountResult = { ok: boolean; message: string; account?: AccountView | null };

async function guard() {
  const admin = await requireAdmin();
  if (!canWrite(admin)) throw new Error("forbidden");
}

function view(row: CandidateAccount): AccountView {
  return {
    login: row.login,
    password: decryptPassword(row.password_enc),
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    lastLoginAt: row.last_login_at,
  };
}

async function load(candidateId: string) {
  const { data } = await createAdminClient()
    .from("candidate_accounts")
    .select("*")
    .eq("candidate_id", candidateId)
    .maybeSingle();
  return data;
}

/** Hisob muddati profilga ham yoziladi — sayt VIP dizaynni faqat muddat ichida ko'rsatadi. */
async function syncVipUntil(candidateId: string, until: string | null) {
  await createAdminClient().from("candidates").update({ vip_until: until }).eq("id", candidateId);
}

function refresh(candidateId: string) {
  revalidatePath("/hisob");
  revalidatePath(`/nomzodlar/${candidateId}`);
  revalidatePath("/nomzodlar");
}

const LOGIN_TAKEN = "Bu login band. Boshqa login tanlang.";

export async function createCandidateAccount(
  candidateId: string,
  rawLogin: string,
  password: string,
  months: number,
): Promise<AccountResult> {
  await guard();
  const login = normalizeLogin(rawLogin);
  const loginError = validateLogin(login);
  if (loginError) return { ok: false, message: loginError };
  const passError = validatePassword(password);
  if (passError) return { ok: false, message: passError };
  if (!isTerm(months)) return { ok: false, message: "Muddatni tanlang: 1, 3 yoki 6 oy." };

  const db = createAdminClient();
  const { data: candidate } = await db.from("candidates").select("id").eq("id", candidateId).maybeSingle();
  if (!candidate) return { ok: false, message: "Nomzod topilmadi." };
  if (await load(candidateId)) return { ok: false, message: "Bu nomzodda hisob allaqachon bor." };

  const { data, error } = await db
    .from("candidate_accounts")
    .insert({
      candidate_id: candidateId,
      login,
      password_hash: await hashPassword(password),
      password_enc: encryptPassword(password),
      expires_at: addMonths(new Date(), months).toISOString(),
    })
    .select("*")
    .single();

  if (error || !data) {
    return { ok: false, message: error?.code === "23505" ? LOGIN_TAKEN : "Hisob yaratilmadi. SQL faylni qayta ishga tushiring." };
  }
  await syncVipUntil(candidateId, data.expires_at);
  refresh(candidateId);
  return { ok: true, message: `Hisob yaratildi: ${months} oyga.`, account: view(data) };
}

export async function updateCandidateLogin(candidateId: string, rawLogin: string): Promise<AccountResult> {
  await guard();
  const login = normalizeLogin(rawLogin);
  const loginError = validateLogin(login);
  if (loginError) return { ok: false, message: loginError };
  const account = await load(candidateId);
  if (!account) return { ok: false, message: "Hisob topilmadi." };
  if (account.login === login) return { ok: true, message: "Login oʻzgarmadi.", account: view(account) };

  const { data, error } = await createAdminClient()
    .from("candidate_accounts")
    .update({ login, updated_at: new Date().toISOString() })
    .eq("id", account.id)
    .select("*")
    .single();
  if (error || !data) return { ok: false, message: error?.code === "23505" ? LOGIN_TAKEN : "Login saqlanmadi." };

  await endAllSessions(account.id);
  refresh(candidateId);
  return { ok: true, message: "Login oʻzgartirildi. Nomzod yangi login bilan kiradi.", account: view(data) };
}

export async function changeCandidatePassword(candidateId: string, password: string): Promise<AccountResult> {
  await guard();
  const passError = validatePassword(password);
  if (passError) return { ok: false, message: passError };
  const account = await load(candidateId);
  if (!account) return { ok: false, message: "Hisob topilmadi." };

  const { data, error } = await createAdminClient()
    .from("candidate_accounts")
    .update({
      password_hash: await hashPassword(password),
      password_enc: encryptPassword(password),
      failed_attempts: 0,
      locked_until: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", account.id)
    .select("*")
    .single();
  if (error || !data) return { ok: false, message: "Parol saqlanmadi." };

  await endAllSessions(account.id);
  refresh(candidateId);
  return { ok: true, message: "Parol oʻzgartirildi. Eski parol endi ishlamaydi.", account: view(data) };
}

/**
 * Muddat: hisob faol bo'lsa — qolgan muddatga qo'shiladi (uzaytirish);
 * muzlatilgan bo'lsa — hozirdan boshlab (qayta aktivlashtirish).
 */
export async function setCandidateTerm(candidateId: string, months: number): Promise<AccountResult> {
  await guard();
  if (!isTerm(months)) return { ok: false, message: "Muddatni tanlang: 1, 3 yoki 6 oy." };
  const account = await load(candidateId);
  if (!account) return { ok: false, message: "Hisob topilmadi." };

  const frozen = isFrozen(account);
  const from = frozen ? new Date() : new Date(account.expires_at);
  const { data, error } = await createAdminClient()
    .from("candidate_accounts")
    .update({ expires_at: addMonths(from, months).toISOString(), updated_at: new Date().toISOString() })
    .eq("id", account.id)
    .select("*")
    .single();
  if (error || !data) return { ok: false, message: "Muddat saqlanmadi." };

  await syncVipUntil(candidateId, data.expires_at);
  refresh(candidateId);
  return {
    ok: true,
    message: frozen ? `Hisob qayta aktivlashtirildi: ${months} oyga.` : `Muddat ${months} oyga uzaytirildi.`,
    account: view(data),
  };
}

/** Hozirning o'zida muzlatish (muddatni tugatish). */
export async function freezeCandidateAccount(candidateId: string): Promise<AccountResult> {
  await guard();
  const account = await load(candidateId);
  if (!account) return { ok: false, message: "Hisob topilmadi." };

  const { data, error } = await createAdminClient()
    .from("candidate_accounts")
    .update({ expires_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("id", account.id)
    .select("*")
    .single();
  if (error || !data) return { ok: false, message: "Muzlatilmadi." };

  await endAllSessions(account.id);
  await syncVipUntil(candidateId, data.expires_at);
  refresh(candidateId);
  return { ok: true, message: "Hisob muzlatildi.", account: view(data) };
}

/** Faqat hisob o'chadi — profil saytda qoladi. */
export async function deleteCandidateAccount(candidateId: string): Promise<AccountResult> {
  await guard();
  const { error } = await createAdminClient().from("candidate_accounts").delete().eq("candidate_id", candidateId);
  if (error) return { ok: false, message: "Hisob oʻchirilmadi." };
  await syncVipUntil(candidateId, null);
  refresh(candidateId);
  return { ok: true, message: "Hisob butunlay oʻchirildi. Profil saytda qoladi.", account: null };
}
