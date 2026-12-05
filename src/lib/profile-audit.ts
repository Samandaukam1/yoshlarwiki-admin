import "server-only";
import { createAdminClient } from "./supabase/admin";
import { cleanText } from "./ai/text";
export type ProfileIssue = {
  id: string;
  name: string;
  updated_at: string;
  changes: {
    field: string;
    before: string;
    after: string;
    reason: string;
    table?: string;
    rowId?: string;
  }[];
};
export async function scanProfiles(id?: string): Promise<ProfileIssue[]> {
  const db = createAdminClient();
  let offset = 0;
  const output: ProfileIssue[] = [];
  for (;;) {
    let query = db
      .from("candidates")
      .select(
        "id,full_name,updated_at,title,intro,about,activity_field,direction,specialization,birth_place",
      )
      .order("id")
      .range(offset, offset + 499);
    if (id) query = query.eq("id", id);
    const { data, error } = await query;
    if (error) throw new Error("Profillarni tekshirib boʻlmadi.");
    for (const profile of data ?? []) {
      const changes: ProfileIssue["changes"] = [];
      for (const field of [
        "title",
        "intro",
        "about",
        "activity_field",
        "direction",
        "specialization",
        "birth_place",
      ] as const) {
        const before = profile[field] || "",
          after = cleanText(before);
        if (before !== after)
          changes.push({
            field,
            before,
            after,
            reason:
              "Imlo, tinish belgilari, ortiqcha belgilar yoki takrorlangan abzaslar.",
          });
      }
      let about =
        changes.find((c) => c.field === "about")?.after || profile.about || "";
      for (const field of ["title", "activity_field"] as const) {
        const before = profile[field] || "";
        if (
          before.length > 180 ||
          /\n|[.!?]\s+[A-Z]|^(assalomu|salom)\b/i.test(before)
        ) {
          const previous = changes.findIndex((c) => c.field === field);
          if (previous >= 0) changes.splice(previous, 1);
          changes.push({
            field,
            before,
            after: "",
            reason:
              "Kasb/faoliyat maydonidagi izohli matn «Haqida» maydoniga saqlanadi. Kasb taxmin qilinmaydi.",
          });
          if (!about.includes(before))
            about = [about, before].filter(Boolean).join("\n\n");
        }
      }
      if (about !== (profile.about || "")) {
        const previous = changes.findIndex((c) => c.field === "about");
        if (previous >= 0) changes.splice(previous, 1);
        changes.push({
          field: "about",
          before: profile.about || "",
          after: cleanText(about),
          reason:
            "Haqiqiy maʼlumot yoʻqolmasligi uchun izohlar shu yerga saqlandi.",
        });
      }
      const issue = {
        id: profile.id,
        name: profile.full_name,
        updated_at: profile.updated_at,
        changes,
      };
      output.push(issue);
    }
    if (!data || data.length < 500) break;
    offset += 500;
  }
  const byId = new Map(output.map((p) => [p.id, p]));
  const sections = [
    ["candidate_education", ["institution", "degree"]],
    ["candidate_experience", ["title", "subtitle", "year_label"]],
    ["candidate_achievements", ["title", "description"]],
    ["candidate_projects", ["title", "description"]],
  ] as const;
  await Promise.all(
    sections.map(async ([table, fields]) => {
      let offset = 0;
      for (;;) {
        let query = db
          .from(table)
          .select("*")
          .order("id")
          .range(offset, offset + 499);
        if (id) query = query.eq("candidate_id", id);
        const { data, error } = await query;
        if (error) throw new Error("Profil boʻlimlarini tekshirib boʻlmadi.");
        for (const raw of data ?? []) {
          const row = raw as unknown as Record<string, unknown>,
            owner = byId.get(String(row.candidate_id));
          if (!owner) continue;
          for (const field of fields) {
            const value = row[field];
            if (typeof value !== "string") continue;
            const after = cleanText(value);
            if (after !== value)
              owner.changes.push({
                field,
                before: value,
                after,
                reason: "Boʻlimdagi matn tozalandi.",
                table,
                rowId: String(row.id),
              });
          }
        }
        if (!data || data.length < 500) break;
        offset += 500;
      }
    }),
  );
  return output;
}
