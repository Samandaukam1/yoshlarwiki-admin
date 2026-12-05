import { provisionMemberships } from "@/lib/membership";
import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function GET(request: Request) {
  const expected = process.env.CRON_SECRET,
    provided =
      request.headers.get("authorization")?.replace(/^Bearer /i, "") || "";
  if (
    !expected ||
    expected.length !== provided.length ||
    !timingSafeEqual(Buffer.from(expected), Buffer.from(provided))
  )
    return Response.json({ ok: false }, { status: 401 });
  await provisionMemberships();
  const { error } = await createAdminClient().rpc("membership_maintenance", {});
  return Response.json({ ok: !error }, { status: error ? 500 : 200 });
}
