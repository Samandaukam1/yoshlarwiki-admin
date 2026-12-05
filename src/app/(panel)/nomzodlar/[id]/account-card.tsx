"use client";

import { Check, Copy, Eye, EyeOff, KeyRound, Loader2, Lock, RefreshCw, Snowflake, Trash2, UserRound, Wand2 } from "lucide-react";
import { useState, useTransition } from "react";

import {
  changeCandidatePassword,
  createCandidateAccount,
  deleteCandidateAccount,
  freezeCandidateAccount,
  setCandidateTerm,
  updateCandidateLogin,
  type AccountResult,
  type AccountView,
} from "../account-actions";
import { Feedback } from "../../bot/forms";
import type { BotResult } from "../../bot/types";
import { Countdown } from "@/components/countdown";
import { Badge, btn, Card, CardTitle, formatDateTime, inputClass } from "@/components/ui";

const TERMS = [12] as const;

/** O'qilishi oson tasodifiy parol (0/O, 1/l kabi chalkash belgilarsiz). */
function randomPassword(length = 10) {
  const alphabet = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

/** F.I.Sh dan login taklifi: "Aliyev Vali" → "aliyev.vali". */
function suggestLogin(name: string) {
  return name
    .toLowerCase()
    .replace(/[ʻʼ'`‘’]/g, "")
    .replace(/[^a-z0-9\s]/g, "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .join(".")
    .slice(0, 32);
}

/**
 * Nomzod hisobi (saytdagi «Kirish» uchun): login va parol ko'rinadi va
 * o'zgartiriladi, muddat 1 / 3 / 6 oy, qolgan vaqt jonli sanaladi.
 */
export function AccountCard({
  candidateId,
  candidateName,
  loginUrl,
  initial,
  disabled,
}: {
  candidateId: string;
  candidateName: string;
  loginUrl: string;
  initial: AccountView | null;
  disabled: boolean;
}) {
  const [account, setAccount] = useState<AccountView | null>(initial);
  const [feedback, setFeedback] = useState<BotResult>({ status: "idle", message: "" });
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState("");
  const [expiredTick, setExpiredTick] = useState(0);

  const run = (key: string, task: () => Promise<AccountResult>) => {
    setBusy(key);
    setFeedback({ status: "idle", message: "" });
    start(async () => {
      try {
        const res = await task();
        setFeedback({ status: res.ok ? "success" : "error", message: res.message });
        if (res.ok && res.account !== undefined) setAccount(res.account);
      } catch {
        setFeedback({ status: "error", message: "Xatolik. Qayta urinib koʻring." });
      } finally {
        setBusy("");
      }
    });
  };

  return (
    <Card>
      <CardTitle>
        <span className="inline-flex items-center gap-2">
          <KeyRound className="size-[18px] text-accent-text" strokeWidth={2} /> Hisob (saytga kirish)
        </span>
      </CardTitle>

      {account ? (
        <ExistingAccount
          key={expiredTick}
          account={account}
          candidateId={candidateId}
          candidateName={candidateName}
          loginUrl={loginUrl}
          disabled={disabled}
          pending={pending}
          busy={busy}
          run={run}
          onExpire={() => setExpiredTick((n) => n + 1)}
        />
      ) : (
        <NewAccount
          candidateId={candidateId}
          candidateName={candidateName}
          disabled={disabled}
          pending={pending}
          busy={busy}
          run={run}
        />
      )}

      <Feedback state={feedback} />
    </Card>
  );
}

type Run = (key: string, task: () => Promise<AccountResult>) => void;

/* ------------------------------------------------------------------ */

function NewAccount({
  candidateId,
  candidateName,
  disabled,
  pending,
  busy,
  run,
}: {
  candidateId: string;
  candidateName: string;
  disabled: boolean;
  pending: boolean;
  busy: string;
  run: Run;
}) {
  const [login, setLogin] = useState(() => suggestLogin(candidateName));
  const [password, setPassword] = useState(() => randomPassword());
  const [months, setMonths] = useState<number>(12);

  return (
    <div className="grid gap-3">
      <p className="text-[12.5px] leading-relaxed text-ink-2">
        Hisob yaratilsa, nomzod saytda <b>«Kirish»</b> orqali oʻz maʼlumotlarini tahrirlay oladi.
      </p>
      <label className="grid gap-1.5">
        <span className="text-[12.5px] font-semibold text-ink">Login</span>
        <input
          value={login}
          onChange={(e) => setLogin(e.target.value.toLowerCase().replace(/\s/g, ""))}
          disabled={disabled}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className={inputClass}
        />
      </label>
      <label className="grid gap-1.5">
        <span className="text-[12.5px] font-semibold text-ink">Parol</span>
        <span className="flex gap-2">
          <input
            value={password}
            onChange={(e) => setPassword(e.target.value.replace(/\s/g, ""))}
            disabled={disabled}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className={`${inputClass} font-mono`}
          />
          <button
            type="button"
            onClick={() => setPassword(randomPassword())}
            disabled={disabled}
            title="Avtomatik yaratish"
            className={btn("secondary", "sm", "shrink-0 px-3")}
          >
            <Wand2 className="size-4" />
          </button>
        </span>
      </label>
      <div className="grid gap-1.5">
        <span className="text-[12.5px] font-semibold text-ink">Muddat</span>
        <div className="grid grid-cols-1 gap-2">
          {TERMS.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMonths(m)}
              disabled={disabled}
              className={btn(months === m ? "primary" : "secondary", "sm")}
            >
              {m === 12 ? "1 yil" : `${m} oy`}
            </button>
          ))}
        </div>
      </div>
      <button
        type="button"
        onClick={() => run("create", () => createCandidateAccount(candidateId, login, password, months))}
        disabled={disabled || pending}
        className={btn("primary", "sm", "w-full")}
      >
        {busy === "create" ? <Loader2 className="size-4 animate-spin" /> : <UserRound className="size-4" />}
        Hisob yaratish
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function ExistingAccount({
  account,
  candidateId,
  candidateName,
  loginUrl,
  disabled,
  pending,
  busy,
  run,
  onExpire,
}: {
  account: AccountView;
  candidateId: string;
  candidateName: string;
  loginUrl: string;
  disabled: boolean;
  pending: boolean;
  busy: string;
  run: Run;
  onExpire: () => void;
}) {
  const frozen = !!account.frozenAt || new Date(account.expiresAt).getTime() <= new Date().getTime();
  const [login, setLogin] = useState(account.login);
  const [show, setShow] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [copied, setCopied] = useState("");

  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(""), 2000);
    } catch {
      /* brauzer ruxsat bermadi */
    }
  };

  const message = [
    `Assalomu alaykum, ${candidateName}!`,
    "",
    "YoshlarWiki’dagi profilingizni tahrirlash uchun:",
    `🔗 ${loginUrl}`,
    `👤 Login: ${account.login}`,
    account.password ? `🔑 Parol: ${account.password}` : null,
    "",
    "«Kirish» tugmasini bosing, login va parolni kiriting.",
  ]
    .filter((x) => x !== null)
    .join("\n");

  return (
    <div className="grid gap-4">
      {/* Holat va qolgan vaqt */}
      <div
        className={`rounded-[12px] border p-3.5 ${frozen ? "border-danger/40 bg-danger-soft" : "border-success/40 bg-success-soft"}`}
      >
        <div className="flex items-center justify-between gap-2">
          <Badge tone={frozen ? "danger" : "success"}>
            {frozen ? (
              <>
                <Snowflake className="mr-1 size-3.5" /> Muzlatilgan
              </>
            ) : (
              "Faol"
            )}
          </Badge>
          <span className="text-[11.5px] text-ink-3">{frozen ? "Muddat tugagan" : "Qolgan vaqt"}</span>
        </div>
        <p className={`mt-2 text-[22px] font-extrabold tracking-[-0.02em] ${frozen ? "text-danger" : "text-ink"}`}>
          <Countdown expiresAt={account.expiresAt} expiredLabel="0 kun 00:00:00" onExpire={frozen ? undefined : onExpire} />
        </p>
        <dl className="mt-2 grid gap-1 text-[12px] text-ink-2">
          <div className="flex justify-between gap-2">
            <dt>Yaratilgan</dt>
            <dd className="font-medium text-ink">{formatDateTime(account.createdAt)}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt>Muddat tugashi</dt>
            <dd className="font-medium text-ink">{formatDateTime(account.expiresAt)}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt>Oxirgi kirish</dt>
            <dd className="font-medium text-ink">{account.lastLoginAt ? formatDateTime(account.lastLoginAt) : "—"}</dd>
          </div>
        </dl>
      </div>

      {/* Muddat: faol — uzaytirish, muzlatilgan — qayta aktivlashtirish */}
      <div className="grid gap-1.5">
        <span className="text-[12.5px] font-semibold text-ink">
          {frozen ? "Qayta aktivlashtirish (hozirdan boshlab)" : "Muddatni uzaytirish"}
        </span>
        <div className="grid grid-cols-1 gap-2">
          {TERMS.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => run(`term-${m}`, () => setCandidateTerm(candidateId, m))}
              disabled={disabled || pending}
              className={btn(frozen ? "primary" : "secondary", "sm")}
            >
              {busy === `term-${m}` ? <Loader2 className="size-4 animate-spin" /> : null}
              {frozen ? `${m === 12 ? "1 yil" : `${m} oy`}` : `+${m === 12 ? "1 yil" : `${m} oy`}`}
            </button>
          ))}
        </div>
      </div>

      {/* Login */}
      <div className="grid gap-1.5">
        <span className="text-[12.5px] font-semibold text-ink">Login</span>
        <span className="flex gap-2">
          <input
            value={login}
            onChange={(e) => setLogin(e.target.value.toLowerCase().replace(/\s/g, ""))}
            disabled={disabled}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className={inputClass}
          />
          <button
            type="button"
            onClick={() => void copy("login", account.login)}
            title="Nusxalash"
            className={btn("secondary", "sm", "shrink-0 px-3")}
          >
            {copied === "login" ? <Check className="size-4" /> : <Copy className="size-4" />}
          </button>
        </span>
        {login !== account.login ? (
          <button
            type="button"
            onClick={() => run("login", () => updateCandidateLogin(candidateId, login))}
            disabled={disabled || pending}
            className={btn("primary", "sm", "w-full")}
          >
            {busy === "login" ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
            Loginni saqlash
          </button>
        ) : null}
      </div>

      {/* Parol */}
      <div className="grid gap-1.5">
        <span className="text-[12.5px] font-semibold text-ink">Parol</span>
        <span className="flex gap-2">
          <span className={`${inputClass} flex items-center font-mono`}>
            {account.password ? (show ? account.password : "•".repeat(Math.min(account.password.length, 14))) : "—"}
          </span>
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            title={show ? "Yashirish" : "Koʻrsatish"}
            className={btn("secondary", "sm", "shrink-0 px-3")}
          >
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
          <button
            type="button"
            onClick={() => account.password && void copy("pass", account.password)}
            disabled={!account.password}
            title="Nusxalash"
            className={btn("secondary", "sm", "shrink-0 px-3")}
          >
            {copied === "pass" ? <Check className="size-4" /> : <Copy className="size-4" />}
          </button>
        </span>
        {!account.password ? (
          <p className="text-[12px] text-ink-3">Parol qayta koʻrsatilmaydi. Zarur boʻlsa vaqtinchalik yangi parol yarating.</p>
        ) : null}

        <span className="mt-1 flex gap-2">
          <input
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value.replace(/\s/g, ""))}
            disabled={disabled}
            aria-label="Yangi parol"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className={`${inputClass} font-mono`}
          />
          <button
            type="button"
            onClick={() => setNewPassword(randomPassword())}
            disabled={disabled}
            title="Avtomatik yaratish"
            className={btn("secondary", "sm", "shrink-0 px-3")}
          >
            <Wand2 className="size-4" />
          </button>
        </span>
        <button
          type="button"
          onClick={() =>
            run("pass", async () => {
              const res = await changeCandidatePassword(candidateId, newPassword);
              if (res.ok) setNewPassword("");
              return res;
            })
          }
          disabled={disabled || pending || !newPassword}
          className={btn("secondary", "sm", "w-full")}
        >
          {busy === "pass" ? <Loader2 className="size-4 animate-spin" /> : <Lock className="size-4" />}
          Parolni oʻzgartirish
        </button>
      </div>

      <button type="button" onClick={() => void copy("msg", message)} className={btn("secondary", "sm", "w-full")}>
        {copied === "msg" ? <Check className="size-4" /> : <Copy className="size-4" />}
        {copied === "msg" ? "Nusxalandi" : "Nomzodga login va parolni nusxalash"}
      </button>

      <div className="grid gap-2 border-t border-line pt-3">
        {!frozen ? (
          <button
            type="button"
            onClick={() => {
              if (window.confirm("Hisob hozir muzlatilsinmi? Nomzod kira olmaydi.")) {
                run("freeze", () => freezeCandidateAccount(candidateId));
              }
            }}
            disabled={disabled || pending}
            className={btn("ghost", "sm", "w-full")}
          >
            {busy === "freeze" ? <Loader2 className="size-4 animate-spin" /> : <Snowflake className="size-4" />}
            Hozir muzlatish
          </button>
        ) : (
          <p className="flex items-center gap-1.5 text-[12px] text-ink-3">
            <RefreshCw className="size-3.5" /> Yuqoridagi muddat tugmasi bilan qayta aktivlashtiring.
          </p>
        )}
        <button
          type="button"
          onClick={() => {
            if (window.confirm("Hisob butunlay oʻchirilsinmi? Profil saytda qoladi, faqat kirish oʻchadi.")) {
              run("delete", () => deleteCandidateAccount(candidateId));
            }
          }}
          disabled={disabled || pending}
          className={btn("danger", "sm", "w-full")}
        >
          {busy === "delete" ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
          Hisobni butunlay oʻchirish
        </button>
      </div>
    </div>
  );
}
