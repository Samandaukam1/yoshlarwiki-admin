"use client";

import { useEffect, useState } from "react";

/** Qolgan vaqt: "29 kun 23:59:59". Har soniyada yangilanadi. */
export function formatLeft(ms: number): string {
  if (ms <= 0) return "0 kun 00:00:00";
  const total = Math.floor(ms / 1000);
  const days = Math.floor(total / 86_400);
  const h = Math.floor((total % 86_400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${days} kun ${pad(h)}:${pad(m)}:${pad(s)}`;
}

/**
 * Jonli teskari hisoblagich. Muddat tugaganda `expiredLabel` ko'rsatiladi
 * va `onExpire` bir marta chaqiriladi.
 */
export function Countdown({
  expiresAt,
  className = "",
  expiredLabel = "Muddati tugagan",
  onExpire,
}: {
  expiresAt: string;
  className?: string;
  expiredLabel?: string;
  onExpire?: () => void;
}) {
  const end = new Date(expiresAt).getTime();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [end]);

  const left = end - now;
  const expired = left <= 0;

  useEffect(() => {
    if (expired) onExpire?.();
    // faqat holat o'zgarganda
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expired]);

  return (
    <span className={`tabular-nums ${className}`} suppressHydrationWarning>
      {expired ? expiredLabel : formatLeft(left)}
    </span>
  );
}
