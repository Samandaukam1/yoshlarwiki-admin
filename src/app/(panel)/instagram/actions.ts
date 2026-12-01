"use server";

import { revalidatePath } from "next/cache";

import { canWrite, requireAdmin } from "@/lib/auth";
import { disconnectInstagram, saveMetaApp } from "@/lib/instagram";

export type AppFormState = { status: "idle" | "success" | "error"; message: string };

export async function disconnectInstagramAction() {
  const admin = await requireAdmin();
  if (!canWrite(admin)) return;
  await disconnectInstagram();
  revalidatePath("/instagram");
  revalidatePath("/nomzodlar");
}

/** Paneldan Meta App ID / App Secret saqlash (Vercel'ga kiritish shart emas). */
export async function saveMetaAppAction(_prev: AppFormState, fd: FormData): Promise<AppFormState> {
  const admin = await requireAdmin();
  if (!canWrite(admin)) return { status: "error", message: "Sizda ruxsat yoʻq." };
  const res = await saveMetaApp(String(fd.get("app_id") ?? ""), String(fd.get("app_secret") ?? ""));
  revalidatePath("/instagram");
  return { status: res.ok ? "success" : "error", message: res.message };
}
