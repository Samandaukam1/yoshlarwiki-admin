import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { accountFromToken } from "@/lib/candidate-account";
import { createHmac, timingSafeEqual } from "node:crypto";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body || !["profile", "article"].includes(body.target))
    return NextResponse.json({ ok: false }, { status: 400 });
  const db = createAdminClient();
  const id = String(body.id ?? "");
  if (
    (body.target === "article" && !/^[1-9]\d{0,14}$/.test(id)) ||
    (body.target === "profile" && !/^[a-f0-9-]{36}$/i.test(id))
  )
    return NextResponse.json({ ok: false }, { status: 400 });
  const target = body.target === "article" ? "article_id" : "profile_id";
  const exists =
    body.target === "article"
      ? await db
          .from("articles")
          .select("id")
          .eq("id", Number(id))
          .eq("status", "published")
          .maybeSingle()
      : await db
          .from("candidates")
          .select("id")
          .eq("id", id)
          .eq("status", "published")
          .maybeSingle();
  if (!exists.data) return NextResponse.json({ ok: false }, { status: 404 });
  if (body.action === "view" && body.target === "article") {
    const secret = process.env.COMMUNITY_SHARED_SECRET,
      visitor = request.headers.get("x-yw-visitor") || "",
      time = request.headers.get("x-yw-time") || "",
      signature = request.headers.get("x-yw-signature") || "";
    if (
      !secret ||
      !/^[a-f0-9]{64}$/.test(visitor) ||
      Math.abs(Date.now() - Number(time)) > 300000 ||
      !/^\d{13}$/.test(time)
    )
      return NextResponse.json({ ok: false }, { status: 403 });
    const expected = createHmac("sha256", secret)
      .update(visitor + ":" + time)
      .digest("hex");
    if (
      signature.length !== expected.length ||
      !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
    )
      return NextResponse.json({ ok: false }, { status: 403 });
    const { error } = await db.rpc("article_view", {
      p_article: Number(id),
      p_visitor: visitor,
    });
    if (error) return NextResponse.json({ ok: false }, { status: 503 });
  }
  const account = await accountFromToken(
    (request.headers.get("authorization") ?? "").replace(/^Bearer /i, ""),
  );
  let q = db.from("member_likes").select("id", { count: "exact", head: true });
  q = body.target === "article" ? q.eq(target, Number(id)) : q.eq(target, id);
  const { count, error: countError } = await q;
  if (countError || count === null)
    return NextResponse.json(
      { ok: false, message: "Like sonini yuklab boʻlmadi." },
      { status: 503 },
    );
  const liked = account
    ? await db
        .from("member_likes")
        .select("id")
        .eq("member_id", account.candidate_id)
        .eq(target, body.target === "article" ? Number(id) : id)
        .maybeSingle()
    : { data: null };
  return NextResponse.json(
    {
      ok: true,
      count: count ?? 0,
      liked: !!liked.data,
      authenticated: !!account,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
