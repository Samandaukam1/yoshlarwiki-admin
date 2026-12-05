"use client";
import { createClient } from "@/lib/supabase/client";
import { useState, useActionState } from "react";
import { moderateArticle, articleImageUpload } from "../actions";
import { idleCms } from "../../nomzodlar/types";
import { btn, inputClass, textareaClass } from "@/components/ui";
import type { Database } from "@/lib/supabase/database.types";
export function ArticleForm({
  article: a,
  disabled,
}: {
  article: Database["public"]["Tables"]["articles"]["Row"];
  disabled: boolean;
}) {
  const [image, setImage] = useState(a.image_url || ""),
    [uploading, setUploading] = useState(false),
    [uploadError, setUploadError] = useState("");
  const [state, action, pending] = useActionState(moderateArticle, idleCms);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={a.id} />
      <label className="block">
        Sarlavha
        <input
          name="title"
          defaultValue={a.title}
          required
          disabled={disabled}
          className={inputClass}
        />
      </label>
      <label className="block">
        Rasm havolasi
        <input
          name="image_url"
          value={image}
          onChange={(e) => setImage(e.target.value)}
          disabled={disabled}
          className={inputClass}
        />
      </label>
      <label className="block">
        PNG/JPG yuklash
        <input
          type="file"
          accept="image/png,image/jpeg"
          disabled={disabled || uploading}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            setUploading(true);
            setUploadError("");
            try {
              const signed = await articleImageUpload(file.type, file.size);
              if (!signed.ok) throw Error(signed.message);
              const { error } = await createClient()
                .storage.from("portraits")
                .uploadToSignedUrl(signed.path, signed.uploadToken, file, {
                  contentType: file.type,
                });
              if (error) throw error;
              setImage(signed.url);
            } catch {
              setUploadError("Rasm yuklanmadi.");
            } finally {
              setUploading(false);
            }
          }}
        />
      </label>
      {uploadError ? <p role="alert">{uploadError}</p> : null}
      {image ? (
        <img src={image} alt="Maqola rasmi" className="max-h-64 rounded-xl" />
      ) : null}
      <label className="block">
        Qisqacha mazmun
        <textarea
          name="summary"
          defaultValue={a.summary}
          disabled={disabled}
          className={textareaClass}
        />
      </label>
      <label className="block">
        Matn
        <textarea
          name="body"
          rows={20}
          defaultValue={a.body}
          disabled={disabled}
          className={textareaClass}
        />
      </label>
      <label className="block">
        Rad etish sababi
        <textarea
          name="reason"
          defaultValue={a.rejection_reason || ""}
          disabled={disabled}
          className={textareaClass}
        />
      </label>
      <div className="flex flex-wrap gap-3">
        {[
          ["pending", "Saqlash"],
          ["published", "Tasdiqlash va nashr etish"],
          ["rejected", "Rad etish"],
          ["archived", "Arxivlash"],
          ["deleted", "Oʻchirish"],
        ].map(([status, label]) => (
          <button
            key={status}
            name="status"
            value={status}
            disabled={disabled || pending || uploading}
            className={btn(status === "deleted" ? "danger" : "secondary")}
          >
            {label}
          </button>
        ))}
      </div>
      {state.message ? (
        <p
          role={
            state.status === "error" || state.status === "warning"
              ? "alert"
              : "status"
          }
        >
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
