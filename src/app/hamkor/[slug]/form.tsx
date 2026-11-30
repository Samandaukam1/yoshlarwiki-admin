"use client";

import { ArrowRight, Check, CircleCheck, Loader2, TriangleAlert } from "lucide-react";
import { useActionState, useState } from "react";

import { submitPartnerApplication, type ApplyState } from "./actions";
import { GenderIcon } from "@/components/gender-icon";
import { ThemeToggle } from "@/components/theme";
import { btn, inputClass } from "@/components/ui";
import { AGE_RANGES } from "@/lib/constants";

const idle: ApplyState = { status: "idle", message: "" };
const SITE = "https://yoshlarwiki.uz";

const NAV = [
  { href: `${SITE}/`, label: "Bosh sahifa" },
  { href: `${SITE}/kategoriyalar`, label: "Kategoriyalar" },
  { href: `${SITE}/yoshlar`, label: "Yoshlar" },
  { href: `${SITE}/reyting`, label: "Reyting" },
  { href: `${SITE}/ariza`, label: "Ariza topshirish", active: true },
  { href: `${SITE}/biz-haqimizda`, label: "Biz haqimizda" },
];

const BULLETS = [
  "Arizani toʻldirish 2 daqiqa vaqt oladi",
  "Maʼlumotlaringiz faqat tahririyat tomonidan koʻriladi",
  "Tasdiqlangach profilingiz saytda eʼlon qilinadi",
];

/**
 * Hamkor havolasidagi ariza formasi — yoshlarwiki.uz/ariza bilan bir xil
 * (matnlar, maydonlar tartibi, +998 prefiks, promokod). Farqi bitta:
 * ariza qaysi hamkor havolasidan kelgani yozib qo'yiladi.
 */
export function PartnerApplyForm({ slug, assetBase = "" }: { slug: string; partnerName?: string; assetBase?: string }) {
  const [state, action, pending] = useActionState(submitPartnerApplication, idle);
  const [gender, setGender] = useState<"" | "ayol" | "erkak">("");
  const [age, setAge] = useState("");
  // Boshqariladigan maydonlar: xato bo'lsa ham yozilganlar o'chib ketmaydi.
  const [values, setValues] = useState({ full_name: "", phone: "", telegram: "", promo_code: "" });
  const set = (key: keyof typeof values, value: string) => setValues((v) => ({ ...v, [key]: value }));
  const done = state.status === "success";
  const bad = (field: string) => state.status === "error" && state.field === field;

  return (
    <div className="relative flex min-h-dvh flex-col bg-bg">
      <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center gap-6 px-5 md:px-8">
          <a href={`${SITE}/`} aria-label="YoshlarWiki — bosh sahifa" className="shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element -- sahifa yoshlarwiki.uz orqali proksi qilinadi */}
            <img src={`${assetBase}/assets/brand/png/logo-horizontal-light.png`} alt="YoshlarWiki" className="h-8 w-auto dark:hidden" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`${assetBase}/assets/brand/png/logo-horizontal-dark.png`} alt="YoshlarWiki" className="hidden h-8 w-auto dark:block" />
          </a>
          <nav aria-label="Asosiy menyu" className="hidden flex-1 items-center justify-center gap-1 lg:flex">
            {NAV.map((item) => (
              <a
                key={item.href}
                href={item.href}
                aria-current={item.active ? "page" : undefined}
                className={`rounded-[10px] px-3 py-2 text-[14px] font-medium transition-colors ${
                  item.active ? "text-accent-text" : "text-ink-2 hover:text-ink"
                }`}
              >
                {item.label}
              </a>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2 lg:ml-0">
            <ThemeToggle />
            <a href={`${SITE}/kirish`} className={btn("primary", "sm")}>
              Kirish
            </a>
          </div>
        </div>
      </header>

      <main id="main" className="relative flex-1">
        <div className="yw-apply-bg" aria-hidden />
        <div className="relative mx-auto grid max-w-[1280px] gap-10 px-5 py-10 md:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,560px)] lg:gap-16 lg:py-16">
          {/* Chap tomon — kirish */}
          <section className="lg:pt-6">
            <nav aria-label="Breadcrumb" className="text-[13px] text-ink-3">
              <a href={`${SITE}/`} className="hover:text-ink">
                Bosh sahifa
              </a>
              <span className="mx-2">/</span>
              <span className="text-ink-2">Ariza topshirish</span>
            </nav>
            <h1 className="mt-4 text-[32px] font-extrabold leading-[1.1] tracking-[-0.03em] text-ink sm:text-[44px]">
              Yoshlar ensiklopediyasiga <span className="text-accent-text">ariza qoldiring</span>
            </h1>
            <p className="mt-4 max-w-[520px] text-[16px] leading-relaxed text-ink-2">
              Oʻzingiz haqingizdagi maʼlumotlarni biz bilan boʻlishing va boshqa yoshlar uchun ilhom manbaiga aylaning.
            </p>
            <ul className="mt-7 grid gap-3.5">
              {BULLETS.map((text) => (
                <li key={text} className="flex items-center gap-3 text-[15px] text-ink">
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-accent-soft text-accent-soft-fg">
                    <Check className="size-4" strokeWidth={2.6} />
                  </span>
                  {text}
                </li>
              ))}
            </ul>
          </section>

          {/* O'ng tomon — forma */}
          {done ? (
            <section className="rounded-panel border border-line bg-surface p-7 text-center shadow-yw sm:p-10">
              <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-success-soft text-success">
                <CircleCheck className="size-7" strokeWidth={1.9} />
              </span>
              <h2 className="mt-5 text-[24px] font-extrabold tracking-[-0.03em] text-ink">Arizangiz qabul qilindi!</h2>
              <p className="mx-auto mt-2 max-w-sm text-[14.5px] leading-relaxed text-ink-2">
                Arizangiz 1–3 ish kuni ichida koʻrib chiqiladi. Tez orada siz bilan bogʻlanamiz.
              </p>
              <a href={`${SITE}/`} className={btn("secondary", "md", "mt-7")}>
                Bosh sahifaga qaytish <ArrowRight className="size-4" />
              </a>
            </section>
          ) : (
            <form action={action} className="rounded-panel border border-line bg-surface p-5 shadow-yw sm:p-8">
              <input type="hidden" name="slug" value={slug} />
              <input type="hidden" name="gender" value={gender} />
              <input type="hidden" name="age_range" value={age} />
              <input type="hidden" name="phone" value={values.phone ? `+998${values.phone.replace(/\D/g, "")}` : ""} />

              <h2 className="text-[22px] font-bold tracking-[-0.02em] text-ink">Ariza formasi</h2>
              <p className="mt-1 text-[14px] text-ink-2">Iltimos, barcha maydonlarni toʻgʻri toʻldiring.</p>

              <div className="mt-6 grid gap-5">
                <FieldBox label="Ism familiya" htmlFor="full_name" error={bad("full_name")}>
                  <input
                    id="full_name"
                    name="full_name"
                    value={values.full_name}
                    onChange={(e) => set("full_name", e.target.value)}
                    required
                    minLength={3}
                    autoComplete="name"
                    className={inputClass}
                  />
                </FieldBox>

                <FieldBox label="Telefon raqamingiz" htmlFor="phone_local" hint="Oʻzbekiston raqami, mamlakat kodi +998" error={bad("phone")}>
                  <div className="flex">
                    <span className="grid h-11 shrink-0 place-items-center rounded-l-[10px] border border-r-0 border-line bg-surface-2 px-3.5 text-[14px] font-semibold tabular-nums text-ink">
                      +998
                    </span>
                    <input
                      id="phone_local"
                      value={values.phone}
                      onChange={(e) => set("phone", e.target.value.replace(/[^\d\s]/g, "").slice(0, 12))}
                      required
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      placeholder="Iltimos ishlaydigan telefon raqam qoldiring"
                      className={`${inputClass} rounded-l-none tabular-nums`}
                    />
                  </div>
                </FieldBox>

                <FieldBox
                  label="Telegram profili ochiq telefon raqam yoki Telegram username"
                  htmlFor="telegram"
                  hint="Username boʻlsa @ kuchukcha belgisi bilan"
                  error={bad("telegram")}
                >
                  <input
                    id="telegram"
                    name="telegram"
                    value={values.telegram}
                    onChange={(e) => set("telegram", e.target.value)}
                    required
                    autoComplete="off"
                    autoCapitalize="none"
                    className={inputClass}
                  />
                </FieldBox>

                <fieldset>
                  <legend className={`text-[14px] font-bold ${bad("gender") ? "text-danger" : "text-ink"}`}>Jinsingiz?</legend>
                  <div className="mt-2.5 grid grid-cols-2 gap-3">
                    {(["ayol", "erkak"] as const).map((g) => (
                      <button
                        key={g}
                        type="button"
                        aria-pressed={gender === g}
                        onClick={() => setGender(g)}
                        className={`flex h-12 items-center justify-center gap-2 rounded-[10px] border text-[14px] font-semibold transition-colors ${
                          gender === g ? "border-accent bg-accent-soft text-accent-soft-fg" : "border-line text-ink-2 hover:bg-surface-hover"
                        }`}
                      >
                        <GenderIcon gender={g} className="size-[18px]" />
                        {g === "ayol" ? "Ayol" : "Erkak"}
                      </button>
                    ))}
                  </div>
                </fieldset>

                <fieldset>
                  <legend className={`text-[14px] font-bold ${bad("age_range") ? "text-danger" : "text-ink"}`}>Yoshingiz</legend>
                  <div className="mt-2.5 grid grid-cols-4 gap-2">
                    {AGE_RANGES.map((a) => (
                      <button
                        key={a.value}
                        type="button"
                        aria-pressed={age === a.value}
                        onClick={() => setAge(a.value)}
                        className={`h-11 rounded-[10px] border text-[14px] font-semibold tabular-nums transition-colors ${
                          age === a.value ? "border-accent bg-accent-soft text-accent-soft-fg" : "border-line text-ink-2 hover:bg-surface-hover"
                        }`}
                      >
                        {a.label}
                      </button>
                    ))}
                  </div>
                </fieldset>

                <FieldBox label="PROMOKOD (Agar boʻlsa)" htmlFor="promo_code" hint="Hamma harfni orasida joy qoldirmasdan bosh harflarda yoziladi">
                  <input
                    id="promo_code"
                    name="promo_code"
                    value={values.promo_code}
                    onChange={(e) => set("promo_code", e.target.value.toUpperCase().replace(/\s+/g, ""))}
                    autoComplete="off"
                    autoCapitalize="characters"
                    className={`${inputClass} font-mono uppercase tracking-wider`}
                  />
                </FieldBox>
              </div>

              {state.status === "error" ? (
                <p role="alert" className="mt-5 flex items-start gap-2.5 rounded-[10px] bg-danger-soft px-3.5 py-2.5 text-[13px] text-danger">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" /> {state.message}
                </p>
              ) : null}

              <button type="submit" disabled={pending} className={btn("primary", "md", "mt-6 w-full")}>
                {pending ? <Loader2 className="size-[18px] animate-spin" /> : null}
                {pending ? "Yuborilmoqda…" : "Ariza yuborish"}
              </button>
              <p className="mt-3 text-center text-[12.5px] text-ink-3">Arizangiz 1–3 ish kuni ichida koʻrib chiqiladi</p>
            </form>
          )}
        </div>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto max-w-[1280px] px-5 py-6 text-center text-[13px] text-ink-3 md:px-8">
          © {new Date().getFullYear()} YoshlarWiki.uz — Barcha huquqlar himoyalangan.
        </div>
      </footer>
    </div>
  );
}

function FieldBox({
  label,
  htmlFor,
  hint,
  error,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  error?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className={`block text-[14px] font-semibold ${error ? "text-danger" : "text-ink"}`}>
        {label}
      </label>
      <div className="mt-2">{children}</div>
      {hint ? <p className="mt-1.5 text-[12.5px] text-ink-3">{hint}</p> : null}
    </div>
  );
}
