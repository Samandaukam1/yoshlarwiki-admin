import "server-only";
import { createAdminClient } from "./supabase/admin";
import { addMonths, generatePassword, hashPassword } from "./candidate-account";
/** Idempotent account provisioning. No existing login, password or membership date is replaced. */
export async function ensureMembership(candidateId: string) {
  const db = createAdminClient();
  const { data: exists, error: readError } = await db
    .from("candidate_accounts")
    .select("id")
    .eq("candidate_id", candidateId)
    .maybeSingle();
  if (readError) throw new Error("Hisobni tekshirib boʻlmadi.");
  if (exists) return;
  const { data: disabled, error: markerError } = await db
    .from("site_settings")
    .select("key")
    .eq("key", `deleted_account_${candidateId}`)
    .maybeSingle();
  if (markerError) throw new Error("Hisob holatini tekshirib boʻlmadi.");
  if (disabled) return;
  const login = `yw.${candidateId.replace(/-/g, "").slice(0, 26)}`;
  const { error } = await db.from("candidate_accounts").insert({
    candidate_id: candidateId,
    login,
    password_hash: await hashPassword(generatePassword(24)),
    password_enc: "",
    expires_at: addMonths(new Date(), 12).toISOString(),
    membership_started_at: new Date().toISOString(),
  });
  if (error && error.code !== "23505")
    throw new Error("Shaxsiy hisob yaratilmadi.");
}
export async function provisionMemberships() {
  const db = createAdminClient();
  let offset = 0,
    total = 0;
  for (;;) {
    const { data, error } = await db
      .from("candidates")
      .select("id")
      .eq("status", "published")
      .order("id")
      .range(offset, offset + 199);
    if (error) throw new Error("Aʼzolar yuklanmadi.");
    const batch = data ?? [];
    let cursor = 0;
    await Promise.all(
      Array.from({ length: Math.min(4, batch.length) }, async () => {
        while (cursor < batch.length) {
          const row = batch[cursor++];
          await ensureMembership(row.id);
          total++;
        }
      }),
    );
    if (!data || data.length < 200) break;
    offset += 200;
  }
  return total;
}
