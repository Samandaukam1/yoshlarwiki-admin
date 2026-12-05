"use client";

import { Download, ImageOff, ImageUp, Loader2, RefreshCw, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { confirmCandidatePhoto, createCandidatePhotoUpload, sendCandidatePostAction } from "../actions";
import { Feedback } from "../../bot/forms";
import type { BotResult } from "../../bot/types";
import { btn, Card, CardTitle } from "@/components/ui";
import { preloadBackgroundModel, processPortrait } from "@/lib/remove-bg";
import { createClient } from "@/lib/supabase/client";

/**
 * Nomzod profili: rasm (fonsiz) va Telegram post ko'rinishi — anketa bo'limidagidek.
 *  - «Rasmni almashtirish»: PNG/JPG tanlanadi → foni avtomatik kesiladi → saqlanadi →
 *    profil va kanaldagi post (bo'lsa) o'zi yangilanadi. Bitta bosish.
 *  - «Postni yangilash»: kanaldagi post rasmi va matni yangilanadi (havola o'zgarmaydi).
 */
export function CandidatePhotoPost({
  candidateId,
  name,
  portraitUrl,
  postImageUrl,
  postUrl,
  published,
  disabled,
}: {
  candidateId: string;
  name: string;
  portraitUrl: string | null;
  postImageUrl: string | null;
  postUrl: string | null;
  published: boolean;
  disabled: boolean;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState(portraitUrl);
  const [postImage, setPostImage] = useState(postImageUrl);
  const [lastPostImageUrl, setLastPostImageUrl] = useState(postImageUrl);
  if (lastPostImageUrl !== postImageUrl) {
    setLastPostImageUrl(postImageUrl);
    setPostImage(postImageUrl);
  }
  const [link, setLink] = useState(postUrl);
  const [busy, setBusy] = useState<"" | "photo" | "post">("");
  const [status, setStatus] = useState("");
  const [feedback, setFeedback] = useState<BotResult>({ status: "idle", message: "" });

  const send = async (blob: Blob, variant: "portrait" | "white") => {
    const signed = await createCandidatePhotoUpload(candidateId, blob.type, blob.size, variant);
    if (!signed.ok) throw new Error(signed.message);
    const { error } = await createClient()
      .storage.from("portraits")
      .uploadToSignedUrl(signed.path, signed.uploadToken, blob, { contentType: blob.type });
    if (error) throw new Error("Rasm yuklanmadi. Qayta urinib koʻring.");
    return signed.path;
  };

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setFeedback({ status: "idle", message: "" });
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setFeedback({ status: "error", message: "Faqat PNG yoki JPG rasm yuklang." });
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setFeedback({ status: "error", message: "Rasm hajmi 15 MB dan oshmasin." });
      return;
    }
    setBusy("photo");
    try {
      setStatus("Fon olib tashlanmoqda…");
      const processed = await processPortrait(file, { removeBackground: true, quality: "precise", onStatus: setStatus });
      if (!processed.removed) throw new Error("Fonni olib tashlab boʻlmadi. Boshqa rasm tanlang.");
      setStatus("Yuklanmoqda…");
      const [portraitPath, whitePath] = await Promise.all([send(processed.cutout, "portrait"), send(processed.white, "white")]);
      setStatus(link && published ? "Profil va Telegram post yangilanmoqda…" : "Profil yangilanmoqda…");
      const saved = await confirmCandidatePhoto(candidateId, portraitPath, whitePath);
      setFeedback({ status: saved.ok ? "success" : "error", message: saved.message });
      if (saved.ok) {
        if (saved.photoUrl) setPhoto(saved.photoUrl);
        if (saved.postImageUrl) setPostImage(saved.postImageUrl);
        if (saved.postUrl) setLink(saved.postUrl);
        router.refresh();
      }
    } catch (e) {
      setFeedback({ status: "error", message: e instanceof Error ? e.message : "Rasm saqlanmadi." });
    } finally {
      setBusy("");
      setStatus("");
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const post = async () => {
    setFeedback({ status: "idle", message: "" });
    setBusy("post");
    setStatus(link ? "Post yangilanmoqda…" : "Kanalga yuborilmoqda…");
    try {
      const res = await sendCandidatePostAction(candidateId, !!link);
      if (res.ok) {
        setLink(res.url);
        if (res.imageUrl) setPostImage(res.imageUrl);
        setFeedback({
          status: "success",
          message: res.updated ? "Telegram’dagi eski post rasmi va matni yangilandi." : "Telegram post kanalga yuborildi.",
        });
        router.refresh();
      } else {
        setFeedback({ status: "error", message: res.message });
      }
    } catch {
      setFeedback({ status: "error", message: "Post yangilanmadi. Qayta urinib koʻring." });
    } finally {
      setBusy("");
      setStatus("");
    }
  };

  return (
    <Card>
      <CardTitle>Rasm va Telegram post</CardTitle>

      {photo ? (
        <div className="grid grid-cols-2 gap-2">
          <a
            href={photo}
            target="_blank"
            rel="noopener noreferrer"
            title="Profil rasmi (fonsiz)"
            className="yw-checker aspect-[4/5] overflow-hidden rounded-photo border border-line"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo} alt={name} className="size-full object-contain" />
          </a>
          {postImage ? (
            <a
              href={link ?? postImage}
              target="_blank"
              rel="noopener noreferrer"
              title="Telegram post"
              className="aspect-[4/5] overflow-hidden rounded-photo border border-line bg-[#06155a]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={postImage} alt={`${name} — post`} className="size-full object-contain" />
            </a>
          ) : (
            <div className="grid aspect-[4/5] place-items-center rounded-photo border border-dashed border-line-strong px-3 text-center text-[12px] text-ink-3">
              Telegram post hali yoʻq
            </div>
          )}
        </div>
      ) : (
        <div className="grid aspect-[4/3] place-items-center rounded-photo border border-dashed border-line-strong text-ink-3">
          <span className="flex flex-col items-center gap-2 text-[13px]">
            <ImageOff className="size-6" /> Rasm yuklanmagan
          </span>
        </div>
      )}

      {link ? (
        <a
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 block truncate text-[12.5px] font-medium text-accent-text hover:underline"
        >
          {link}
        </a>
      ) : null}

      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onPointerDown={() => preloadBackgroundModel("precise")}
        onChange={(e) => void pick(e.target.files?.[0])}
      />

      <div className="mt-3 grid gap-2">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onMouseEnter={() => preloadBackgroundModel("precise")}
          disabled={disabled || !!busy}
          className={btn("secondary", "sm", "w-full")}
        >
          {busy === "photo" ? <Loader2 className="size-4 animate-spin" /> : <ImageUp className="size-4" />}
          Rasmni almashtirish (PNG / JPG)
        </button>
        <button
          type="button"
          onClick={() => void post()}
          disabled={disabled || !!busy || !published || !photo}
          className={btn("primary", "sm", "w-full")}
        >
          {busy === "post" ? (
            <Loader2 className="size-4 animate-spin" />
          ) : link ? (
            <RefreshCw className="size-4" />
          ) : (
            <Send className="size-4" />
          )}
          {link ? "Rasm va matnni yangilash" : "Kanalga yuborish"}
        </button>
        {photo ? (
          <a href={photo} target="_blank" rel="noopener noreferrer" download className={btn("ghost", "sm", "w-full")}>
            <Download className="size-4" /> Rasmni yuklab olish
          </a>
        ) : null}
      </div>

      {status ? <p className="mt-2 text-[12.5px] text-ink-2">{status}</p> : null}
      {!published ? <p className="mt-2 text-[12px] text-ink-3">Post uchun avval profilni nashr eting.</p> : null}
      <Feedback state={feedback} />
      <p className="mt-3 text-[12px] leading-relaxed text-ink-3">
        Yangi rasmning foni avtomatik olib tashlanadi. Post mavjud boʻlsa, rasm almashtirilganda u ham oʻzi yangilanadi.
      </p>
    </Card>
  );
}
