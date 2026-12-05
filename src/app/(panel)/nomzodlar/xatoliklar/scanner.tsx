"use client";
import { useState } from "react";
import { scan, correctProfile } from "./actions";
import type { ProfileIssue } from "@/lib/profile-audit";
import { btn, Card } from "@/components/ui";
export function Scanner() {
  const [rows, setRows] = useState<ProfileIssue[]>([]),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [progress, setProgress] = useState({ done: 0, failed: 0, total: 0 });
  const fix = async (items: ProfileIssue[]) => {
    setBusy(true);
    const state = { done: 0, failed: 0, total: items.length };
    setProgress({ ...state });
    try {
      for (const item of items) {
        const res = await correctProfile(item.id, item.updated_at);
        if (res.ok)
          setRows((prev) =>
            prev.map((p) => (p.id === item.id ? { ...p, changes: [] } : p)),
          );
        else {
          state.failed++;
          setMessage(res.message);
        }
        state.done++;
        setProgress({ ...state });
      }
    } catch {
      setMessage(
        "Server bilan bogʻlanib boʻlmadi. Avvalgi maʼlumotlar saqlandi.",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-5">
      <div className="flex gap-3">
        <button
          className={btn("primary")}
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              setRows(await scan());
              setMessage("Tekshiruv yakunlandi.");
            } catch (e) {
              setMessage(
                e instanceof Error ? e.message : "Tekshiruv bajarilmadi.",
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          Tekshirish
        </button>
        <button
          className={btn("secondary")}
          disabled={busy || !rows.some((p) => p.changes.length)}
          onClick={() => void fix(rows.filter((p) => p.changes.length))}
        >
          Hammasini tuzatish
        </button>
      </div>
      <p role="status">{message}</p>
      <p>
        Jami tekshirildi: {rows.length} · Xatolik aniqlandi:{" "}
        {rows.filter((p) => p.changes.length).length} · Xatoliksiz:{" "}
        {rows.filter((p) => !p.changes.length).length}
      </p>
      {progress.total ? (
        <p>
          Tuzatildi: {progress.done - progress.failed} · Qoldi:{" "}
          {progress.total - progress.done} · Xato: {progress.failed}
        </p>
      ) : null}
      {rows
        .filter((p) => p.changes.length)
        .map((p) => (
          <Card key={p.id}>
            <h2 className="font-semibold">{p.name}</h2>
            <ul className="my-3 space-y-3">
              {p.changes.map((c) => (
                <li key={`${c.table || "profile"}:${c.rowId || ""}:${c.field}`}>
                  <strong>{c.field}</strong>
                  <p className="text-sm text-ink-3">{c.reason}</p>
                  <del className="block whitespace-pre-wrap text-sm">
                    {c.before}
                  </del>
                  <p className="whitespace-pre-wrap text-sm text-success">
                    {c.after}
                  </p>
                </li>
              ))}
            </ul>
            <button
              className={btn("secondary")}
              disabled={busy}
              onClick={() => void fix([p])}
            >
              Tuzatish
            </button>
          </Card>
        ))}
    </div>
  );
}
