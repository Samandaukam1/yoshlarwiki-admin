# Asosiy sayt (yoshlarwiki.uz) uchun — VIP profil foni, VIP badge va ko'rishlar soni

Bu zip'da faqat **admin panel** bor. Quyidagi ikki o'zgarish **asosiy sayt** kodiga
qo'shilishi kerak (bazadagi tayyorgarlik admin panel tomonidan qilingan).

Avval Supabase → SQL Editor → `supabase/yoshlarwiki 2.0.sql` ni qayta **Run** qiling.

---

## 1. Profil foni: Oddiy yoki VIP (Ko'k / Oltin / Pushti)

Admin panel → **Nomzodlar → profil → «Profil foni»** da tanlanadi. Bazada:

| ustun | qiymat |
|---|---|
| `candidates.theme_color` | `standard` (oddiy, asl fon) · `blue` · `gold` · `pink` |
| `candidates.profile_bg_url` | VIP bo'lsa — rasmning to'liq manzili (masalan `https://yoshlarwiki-admin.vercel.app/profile-bg/gold.jpg`), oddiy bo'lsa `null` |

Rasmlar admin panelning `public/profile-bg/` papkasida (1672×941, yuqori sifat).
Xohlasangiz ularni saytning o'z `public/` papkasiga ham ko'chirib olishingiz mumkin.

### Profil sahifasida

Profilni o'qiyotgan so'rovga `theme_color, profile_bg_url` ni qo'shing, keyin hero bo'limiga:

```tsx
const vip = candidate.theme_color !== "standard" && !!candidate.profile_bg_url;
const accent = { blue: "#1546e0", gold: "#c98a00", pink: "#d6168f" }[candidate.theme_color] ?? "#1546e0";

<section
  className={vip ? "yw-hero yw-hero--vip" : "yw-hero"}
  style={vip ? ({ "--yw-hero-bg": `url(${candidate.profile_bg_url})`, "--yw-vip": accent } as React.CSSProperties) : undefined}
>
  {/* sarlavha, ism, «Batafsil», portret — hozirgidek */}
</section>
{/* 5 ta maʼlumot kartochkasi (Tugʻilgan sana …) — hero ichida eng pastda qolsin */}
```

```css
/* VIP hero: tepa qism to'liq rasm bilan qoplanadi, pastga qarab sahifa foniga silliq o'tadi */
.yw-hero--vip { position: relative; overflow: hidden; color: #fff; padding-bottom: 150px; }
.yw-hero--vip::before {            /* rasm — shahar manzarasi o'ngda, portret ortida qoladi */
  content: ""; position: absolute; inset: 0;
  background: var(--yw-hero-bg) center bottom / cover no-repeat;
  transform: scaleX(-1);
}
.yw-hero--vip::after {              /* matn o'qilishi uchun yengil soya + pastda sahifa foniga o'tish */
  content: ""; position: absolute; inset: 0; pointer-events: none;
  background:
    linear-gradient(90deg, rgba(0,0,0,.22) 0%, rgba(0,0,0,.05) 45%, transparent 70%),
    linear-gradient(180deg, transparent 82%, var(--page-bg, #f4f0ea) 100%);
}
.yw-hero--vip > * { position: relative; z-index: 1; }
.yw-hero--vip h1, .yw-hero--vip .eyebrow, .yw-hero--vip .title, .yw-hero--vip .intro { color: #fff; }
.yw-hero--vip .btn-primary { background: #fff; color: var(--yw-vip); }
/* 5 ta kartochka hero rasmining pastki qismini yopib turadi */
.yw-hero--vip + .yw-info-cards { margin-top: -150px; position: relative; z-index: 2;
  box-shadow: 0 20px 50px rgba(0,0,0,.18); }
```

VIP profilda logo uchun oq matnli varianti (`logo-horizontal-dark.png`) ishlatiladi.
Oddiy profil (`standard`) — hech narsa o'zgarmaydi.

---

## 2. Ko'rishlar soni: har ochilish / yangilash (F5) = +1

Bazadagi `increment_candidate_view(p_slug)` har chaqiruvda **+1** qiladi va **yangi sonni qaytaradi**
(admin paneldagi «Yangilangan» vaqti o'zgarmaydi). Sayt tomonda 3 ta narsa kerak:

**a) Sahifa keshlanmasin** — profil sahifasi (`app/yoshlar/[slug]/page.tsx`) faylining boshiga:

```ts
export const dynamic = "force-dynamic";
```

(yoki `revalidate` qoldirilsa ham bo'ladi — sanash baribir brauzerda bo'lgani uchun; lekin boshlang'ich son eskiroq ko'rinadi).

**b) Sanash brauzerda, HAR yuklanishda** — yangi fayl `components/view-counter.tsx`:

```tsx
"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export function ViewCounter({ slug, initial }: { slug: string; initial: number }) {
  const [views, setViews] = useState(initial);
  useEffect(() => {
    // Har ochilish va har yangilash (F5) — +1. "Bir marta sanash" tekshiruvi YO'Q.
    createClient()
      .rpc("increment_candidate_view", { p_slug: slug })
      .then(({ data }) => { if (typeof data === "number") setViews(data); });
  }, [slug]);
  return <span>{views.toLocaleString("uz-UZ")}</span>;
}
```

Profil sahifasida `👁 {candidate.view_count}` o'rniga:

```tsx
👁 <ViewCounter slug={candidate.slug} initial={candidate.view_count} />
```

**c) Eskisini o'chiring** — server tomondagi `increment_candidate_view` chaqiruvi va
cookie / localStorage / sessionStorage bilan "bu odam ko'rgan" tekshiruvini olib tashlang
(aks holda bitta ochilish 2 marta sanaladi yoki yangilaganda oshmaydi).

> Development rejimida (`npm run dev`) React `useEffect`ni ikki marta ishlatadi — +2 bo'lishi mumkin.
> Production (Vercel) da har yuklanish aniq +1.

---

## 3. VIP badge — profil sahifasida «VIP» belgisi

Admin panel → Nomzodlar → profil → **VIP** yoqiladi. Bazada:

| ustun | maʼno |
|---|---|
| `candidates.is_vip` | `true` — VIP |
| `candidates.vip_until` | VIP amal qiladigan muddat (kabinet hisobi muddati). O'tib ketsa — VIP ko'rinmaydi |

Profilni o'qiyotgan so'rovga `is_vip, vip_until` ni qo'shing. Yangi fayl `components/vip-badge.tsx`:

```tsx
export function isVipActive(c: { is_vip?: boolean | null; vip_until?: string | null }) {
  return !!c.is_vip && (!c.vip_until || new Date(c.vip_until).getTime() > Date.now());
}

export function VipBadge({ size = "md" }: { size?: "sm" | "md" }) {
  return (
    <span className={`yw-vip-badge yw-vip-badge--${size}`} title="VIP aʼzo">
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
        <path d="M3 7.5 7.5 11 12 4l4.5 7L21 7.5 19 18H5L3 7.5Z" />
        <rect x="5" y="19.2" width="14" height="1.8" rx=".9" />
      </svg>
      VIP
    </span>
  );
}
```

```css
.yw-vip-badge {
  display: inline-flex; align-items: center; gap: .35em; vertical-align: middle;
  padding: .28em .7em; border-radius: 999px;
  font-weight: 800; letter-spacing: .06em; line-height: 1; color: #3d2a00;
  background: linear-gradient(135deg, #fff1b8 0%, #f5c84c 45%, #c9a227 100%);
  box-shadow: 0 2px 10px rgba(201, 162, 39, .45), inset 0 0 0 1px rgba(255, 255, 255, .55);
}
.yw-vip-badge svg { width: 1.05em; height: 1.05em; }
.yw-vip-badge--md { font-size: 13px; }
.yw-vip-badge--sm { font-size: 10.5px; }
```

Qayerga qo'yiladi:

```tsx
// Profil sahifasi — ism yonida:
<h1>
  {candidate.full_name}{" "}
  {isVipActive(candidate) ? <VipBadge /> : null}
</h1>

// Ro'yxat / kartochkalar (bosh sahifa, qidiruv, kategoriya) — ism yonida kichik:
{isVipActive(c) ? <VipBadge size="sm" /> : null}
```

Kartochkalar uchun ham so'rovlarga `is_vip, vip_until` ni qo'shishni unutmang.

---
