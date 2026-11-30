# Telegram bot va anketa — ishga tushirish

## 1. Supabase
Supabase → **SQL Editor** → `supabase/yoshlarwiki 2.0.sql` ni toʻliq qoʻyib **Run** bosing. Bu bitta fayl hammasini yaratadi (admin panel, bot, anketa, kanal, ariza boti). Qayta ishga tushirish xavfsiz — yangilanishlardan keyin ham shu faylni qayta ishga tushirish kifoya.

Birinchi admin: Authentication → Users → Add user, soʻng fayl oxiridagi `insert into public.admin_users …` qatorini emailingiz bilan ishga tushiring.

## 2. Vercel (Settings → Environment Variables)
Faqat **bitta** kalit kerak:

| Kalit | Qiymat |
|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API Keys → **secret** kalit (`sb_secret_…`) |

Supabase URL va publishable kalit `src/lib/config.ts` ichida yozilgan. Admin panel manzili Vercel'dan avtomatik olinadi.
Ixtiyoriy: `ANTHROPIC_API_KEY` (AI imlo tuzatish), `NEXT_PUBLIC_ADMIN_URL` (o'z domeningiz bo'lsa).

## 3. Botni ulash
1. @BotFather → `/newbot` → token oling.
2. Admin panel → **Telegram bot** → token va username → **Botni ulash** (webhook avtomatik oʻrnatiladi).
3. **Telegram adminlar** → ism + `@username` qoʻshing (istalgancha). Ular botga kirib **/start** bosadi.

## Kanal
Admin panel → **Telegram bot** → «Telegram kanal va post havolalari»: kanal (`https://t.me/kanal`), Instagram, Telegram va ariza uchun sayt havolasi. Botni kanalga **admin** qiling (xabar yuborish huquqi bilan).

## Jarayon
1. **Botda** ikki tugma: 📝 Anketa yaratish va 📊 Statistika. Anketa yaratish → nomzod jinsi → F.I.Sh → nusxalanadigan tayyor matn (havola bilan).
2. **Nomzod** anketani toʻldiradi (qizlar — pushti, oʻgʻil bolalar — koʻk). Rasm yuklanganda foni brauzerda avtomatik olib tashlanadi.
3. Nomzod «Yuborish»ni bosishi bilan havolani yaratgan adminga botda xabar keladi: **«… anketani toʻldirdi. 💳 Toʻlov qildimi? ✅ Ha / ❌ Yoʻq»**.
4. **✅ Ha** → hammasi avtomatik: profil yaratiladi va saytda chiqadi, kanalga shablonli post ketadi, mos ariza «Nomzodga aylantirildi» boʻladi, adminga «Profil tayyor» va nomzodga forward qilinadigan chiroyli xabar keladi (WEB SAHIFA / TELEGRAM — havolalar F.I.Sh ichida).
   **❌ Yoʻq** → anketa «Toʻlanmagan» boʻlib qoladi; keyin admin panelda «Qoʻlda: toʻlov qilingan → chop etish» bosiladi.
5. **Admin panel → Anketalar → anketa:** «Maʼlumotlarni tahrirlash» va «Rasmni almashtirish» (foni aniq model bilan avtomatik kesiladi). Profil saytda boʻlsa, saqlanganda profil ham, kanaldagi post ham (rasm va matn) avtomatik yangilanadi — post havolasi oʻzgarmaydi. Buning uchun bot kanalda **«Xabarlarni tahrirlash»** huquqiga ega boʻlishi kerak.
6. **Nomzodlar:** yuborilgan har bir anketa Nomzodlar boʻlimiga qoralama profil boʻlib qoʻshiladi (anketa ham oʻz joyida qoladi). Nomzod → profil → «Rasm va Telegram post»: fonsiz rasm va post koʻrinishi, **Rasmni almashtirish** (PNG/JPG, fon avtomatik kesiladi, post ham oʻzi yangilanadi) va **Postni yangilash**.
7. **Anketadagi rasm:** PNG yoki JPG qabul qilinadi, foni yuklanishi bilan avtomatik olib tashlanadi (tugma yoʻq).

## Kanalga ommaviy post (Nomzodlar sahifasi)
Post — eski shablon (`template.jpg`) + rasmiy matn, xuddi anketadan chiqqandek. Qoʻlda qoʻshilgan nomzodlar uchun profil maʼlumotlaridan olinadi.
- Har qatorda belgi (☑), **Hammasini tanlash**, **Tanlanganlarga yuborish**.
- **Yuborilmaganlarning hammasiga** / **Barcha nomzodlarga** — sahifada koʻrinmaganlari ham.
- Faqat nashr etilgan profillarga. Telegram cheklovi uchun postlar orasida ~3 soniya pauza; jarayon va xatolar sahifada koʻrinadi.
- Bitta nomzodga: profil sahifasidagi «Telegram post» kartasi.

## Telegram post rasmi (shablon)
`src/assets/post/template.jpg` (1254×1254) ustiga: oʻngda nomzodning fonsiz rasmi, 1-qutida F.I.Sh, 2-qutida taʼlim, 3-qutida eng katta yutuq.
- Matnni AI emas, kod qisqartiradi: mashhur oliygohlar qisqartmasi (TATU, OʻzMU…), «talabasi», «3-kurs» kabi soʻzlar olib tashlanadi; qutiga sigʻmasa shrift kichrayadi, oxirida «…».
- Yutuq boʻlmasa `template-2.jpg` (3-qutisiz) ishlatiladi.
- Shablonni almashtirish: shu ikki faylni bir xil oʻlchamda (1254×1254) yangisiga almashtiring.

## Ariza boshqaruv bot
Admin panel → **Telegram bot** → «Ariza boshqaruv bot» yorligʻi. Anketa botidan **alohida** bot kerak (@BotFather → /newbot).
1. Token va username → **Botni ulash**.
2. **Bot adminlari** → ism + **Telegram ID** (faqat ID orqali ishlaydi, begonaga hech narsa koʻrsatmaydi). ID’ni bilmasangiz, odam botga /start yozsin — bot ID’ni koʻrsatadi.
3. Botda: **🆕 Yangi arizalar**, **📋 Jami arizalar** (10 tadan, ⬅️ ➡️ bilan), **❌ Arizani bekor qilish** (Telegram username orqali, tasdiqlansa «Rad etildi»).

Muddati oʻtgan havolalar **avtomatik** oʻchiriladi: SQL fayl pg_cron orqali har 15 daqiqada tozalashni yoqadi, admin panel ham har yangi havola yaratilganda va «Anketalar» sahifasi ochilganda tozalaydi.

## Nomzod kabineti (saytda «Kirish»)
1. SQL faylni qayta ishga tushiring (`candidate_accounts`, `candidate_sessions` jadvallari yaratiladi).
2. Admin panel → **Nomzodlar** → F.I.Sh bo'yicha qidiring → profil → **«Hisob (saytga kirish)»**:
   login + parol (✨ avtomatik yaratish) + muddat **1 / 3 / 6 oy** → «Hisob yaratish».
3. Kartada: login va parol (👁 ko'rsatish, nusxalash, o'zgartirish), yaratilgan sana, muddat tugashi va
   **jonli hisoblagich** (masalan, `29 kun 23:59:59`). Ro'yxatda ham har nomzod yonida ko'rinadi.
4. Muddat tugasa hisob **avtomatik muzlaydi** → «Qayta aktivlashtirish» (1 / 3 / 6 oy, hozirdan boshlab).
   Faol hisobda shu tugmalar muddatni uzaytiradi. «Hozir muzlatish» va «Hisobni butunlay o'chirish» (profil qoladi).
5. Nomzod saytda «Kirish» → login / parol → o'z ma'lumotlarini tahrirlaydi (F.I.Sh, ta'lim, tajriba, yutuq,
   loyiha, tarmoqlar, rasm). «Saqlash» → profil va Telegram post avtomatik yangilanadi.
   SEO / OpenGraph, havola (slug), kategoriya, holatga tegilmaydi. Ro'yxatdan o'tish va «Parolni unutdim» yo'q.
6. Xavfsizlik: 5 marta xato parol → 15 daqiqa blok. Parol bazada shifrlangan (kalit — SUPABASE_SERVICE_ROLE_KEY);
   bu kalit almashtirilsa, eski parollar adminda ko'rinmaydi (kirish ishlayveradi) — yangi parol qo'ying.
7. Sayt (user) Vercel'da `NEXT_PUBLIC_ADMIN_URL` = admin panel manzili bo'lishi kerak
   (bo'lmasa `https://yoshlarwiki-admin.vercel.app` ishlatiladi).

## VIP profil dizayni
- Admin: Nomzodlar → profil → **«VIP profil»** kalitini yoqadi (ro'yxatda 👑 belgisi chiqadi).
- Nomzod saytdagi kabinetida **«Profil dizayni»**dan tanlaydi: Odatiy, **To'q ko'k**, **To'q pushti**, **Gold**.
  Har biri kunduzgi va tungi rejimga moslashadi; profil sahifasi to'liq (sarlavha, menyu, futer ham) shu ranglarda
  va **Monospace** (JetBrains Mono) shriftda ochiladi.
- Kabinet hisobi muddati tugasa — hisob avtomatik muzlaydi va profil **o'zi odatiy dizaynga qaytadi**
  (sayt `vip_until` ni tekshiradi; sahifa keshi tufayli ko'pi bilan ~5 daqiqada).

## Hamkor bo'limi (Admin panel → Hamkor)
Avval `supabase/yoshlarwiki 2.0.sql` ni qayta **Run** qiling (yoki faqat `supabase/migrations/20261129210000_hamkor.sql`).

Uchta yorliq:
1. **Bot** — @BotFather'da alohida bot yarating → token + username → **Botni ulash**. «Kimlar boshqaradi»: ism + **Telegram ID** + qaysi arizalarni ko'radi (barcha hamkorlar yoki faqat bitta hamkor). Botda: 🆕 Yangi arizalar, 📋 Jami arizalar, 📊 Statistika. Yangi ariza tushsa — darhol xabar keladi.
2. **Hamkorlar** — F.I.Sh yoziladi, havola avtomatik: `yoshlarwiki.uz/hamkor/sanjar` (ism band bo'lsa `sanjar-2`). Nusxalash, ochish, to'xtatish, o'chirish (hamkor o'chirilsa — undan kelgan barcha arizalar ham o'chadi).
3. **Arizalar** — hamkor havolalaridan kelgan arizalar CRM: hamkor/status/jins/yosh/sana filtrlari, «Arizalarni tozalash» (filtrda hamkor tanlansa — faqat o'shaniki), status, ichki izoh, tarix, nomzodga aylantirish, o'chirish. Asosiy «Arizalar»ga aralashmaydi.
