"use client";

import { Crown, Loader2 } from "lucide-react";
import { Countdown } from "@/components/countdown";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { setCandidateVip } from "../actions";
import { Card, CardTitle } from "@/components/ui";
import { VIP_THEME_LABELS, type VipTheme } from "@/lib/vip-theme";

const SWATCH: Record<VipTheme, string> = {
  default: "linear-gradient(135deg,#f6f2ea,#e7edfb)",
  navy: "linear-gradient(135deg,#071027,#14307a)",
  pink: "linear-gradient(135deg,#1f0616,#ad1457)",
  gold: "linear-gradient(135deg,#120e05,#c9a227)",
};

/** VIP: yoqilsa nomzod saytdagi kabinetida profil dizaynini o'zi tanlaydi. */
export function VipCard({
  candidateId,
  initial,
  theme,
  expiresAt,
  disabled,
}: {
  candidateId: string;
  initial: boolean;
  theme: VipTheme;
  expiresAt?: string | null;
  disabled: boolean;
}) {
  const router = useRouter();
  const [months, setMonths] = useState(1);
  const [vip, setVip] = useState(initial);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [pending, start] = useTransition();

  const toggle = () => {
    const next = !vip;
    start(async () => {
      const res = await setCandidateVip(candidateId, next, months);
      if (res.ok) {
        setVip(next);
        router.refresh();
      }
      setMessage({ ok: res.ok, text: res.message });
    });
  };

  return (
    <Card className={vip ? "border-[#c9a227]" : ""}>
      <CardTitle>
        <span className="inline-flex items-center gap-2">
          <Crown
            className={`size-[18px] ${vip ? "text-[#c9a227]" : "text-ink-3"}`}
            strokeWidth={2}
          />{" "}
          VIP profil
        </span>
      </CardTitle>
      <select
        aria-label="VIP muddati"
        value={months}
        onChange={(e) => setMonths(Number(e.target.value))}
        disabled={disabled || pending}
        className="mb-3 rounded-lg border border-line bg-surface p-2"
      >
        <option value={1}>1 oy</option>
        <option value={3}>3 oy</option>
        <option value={6}>6 oy</option>
      </select>
      <button
        type="button"
        role="switch"
        aria-checked={vip}
        onClick={toggle}
        disabled={disabled || pending}
        className="flex w-full items-center gap-3 rounded-[12px] border border-line p-3 text-left transition-colors hover:bg-surface-hover disabled:opacity-60"
      >
        <span
          className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${vip ? "bg-[#c9a227]" : "bg-line-strong"}`}
        >
          <span
            className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-transform ${vip ? "translate-x-[22px]" : "translate-x-0.5"}`}
          />
        </span>
        <span className="min-w-0 flex-1 text-[13px] font-semibold text-ink">
          {vip ? "VIP yoqilgan" : "VIP oʻchiq"}
        </span>
        {pending ? (
          <Loader2 className="size-4 animate-spin text-ink-3" />
        ) : null}
      </button>

      {vip ? (
        <button
          className="mt-3 w-full rounded-lg border border-line px-3 py-2 text-sm"
          disabled={disabled || pending}
          onClick={() =>
            start(async () => {
              const res = await setCandidateVip(candidateId, true, months);
              setMessage({
                ok: res.ok,
                text: res.ok ? "VIP muddati uzaytirildi." : res.message,
              });
              if (res.ok) router.refresh();
            })
          }
        >
          VIP muddatini uzaytirish
        </button>
      ) : null}
      {vip ? (
        <p className="mt-3 flex items-center gap-2 text-[12.5px] text-ink-2">
          <span
            className="size-5 shrink-0 rounded-md border border-line"
            style={{ background: SWATCH[theme] }}
          />
          Tanlangan dizayn:{" "}
          <b className="text-ink">{VIP_THEME_LABELS[theme]}</b>
        </p>
      ) : null}
      {vip && expiresAt ? (
        <p className="mt-3 text-sm">
          VIP tugashi: {expiresAt.slice(0, 10)} ·{" "}
          <Countdown expiresAt={expiresAt} />
        </p>
      ) : null}
      {message ? (
        <p
          className={`mt-2 text-[12.5px] ${message.ok ? "text-success" : "text-danger"}`}
        >
          {message.text}
        </p>
      ) : null}
      <p className="mt-3 text-[12px] leading-relaxed text-ink-3">
        VIP nomzod saytdagi kabinetida profil dizaynini oʻzi tanlaydi: Toʻq
        koʻk, Toʻq pushti yoki Gold — kunduzgi va tungi rejimga moslashadi,
        Monospace shriftda. Hisob muddati tugasa profil odatiy dizaynga qaytadi.
      </p>
    </Card>
  );
}
