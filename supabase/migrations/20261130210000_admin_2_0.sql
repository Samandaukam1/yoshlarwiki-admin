begin;
set local lock_timeout='5s';
set local statement_timeout='20s';
-- =====================================================================
-- YoshlarWiki admin 2.0
-- Supabase → SQL Editor → to'liq qo'ying → Run. Qayta ishga tushirish xavfsiz.
--
-- 1) Instagram ulash (Meta App ID/Secret va token panelda kiritiladi — faqat server ko'radi)
-- 2) Nomzodlar: Instagram post havolasi va collab niki
-- Hamkor bo'limi admin paneldan olib tashlangan. Uning jadvallari
-- (partners, partner_applications, ...) ma'lumot yo'qolmasligi uchun
-- o'chirilmaydi — kerak bo'lmasa, fayl oxiridagi izohli qatorlarni ishlating.
-- =====================================================================

/* -------------------------------------------------------------------
   1. Instagram sozlamalari (bitta qator, id = 1)
------------------------------------------------------------------- */
create table if not exists public.instagram_settings (
  id                    smallint primary key default 1 check (id = 1),
  app_id                text,
  app_secret            text,
  ig_user_id            text,
  username              text,
  page_id               text,
  page_name             text,
  access_token          text,
  user_token_expires_at timestamptz,
  connected_at          timestamptz,
  last_error            text,
  last_checked_at       timestamptz,
  updated_at            timestamptz not null default now()
);

-- Token maxfiy: RLS yoqilgan, siyosat yo'q — faqat service_role (server) o'qiydi/yozadi.
alter table public.instagram_settings enable row level security;
revoke all on public.instagram_settings from public, anon, authenticated;
grant all on public.instagram_settings to service_role;

-- Jadval oldinroq yaratilgan bo'lsa ham ustunlar qo'shiladi.
alter table public.instagram_settings add column if not exists app_id     text;
alter table public.instagram_settings add column if not exists app_secret text;

insert into public.instagram_settings (id) values (1) on conflict (id) do nothing;

/* -------------------------------------------------------------------
   2. Nomzodlar: Instagram post
------------------------------------------------------------------- */
alter table public.candidates add column if not exists instagram_post_url  text;
alter table public.candidates add column if not exists instagram_posted_at timestamptz;
alter table public.candidates add column if not exists instagram_collab    text;

/* -------------------------------------------------------------------
   3. Tezlik: Nomzodlar ro'yxati sahifalab ochiladi
------------------------------------------------------------------- */
create index if not exists candidates_updated_at_idx on public.candidates (updated_at desc);
create index if not exists anketalar_candidate_id_idx on public.anketalar (candidate_id);
create index if not exists anketalar_status_created_idx on public.anketalar (status, created_at desc);

notify pgrst, 'reload schema';

/* -------------------------------------------------------------------
   (Ixtiyoriy) Hamkor jadvallarini butunlay o'chirish.
   DIQQAT: hamkor arizalari qaytarib bo'lmaydigan tarzda o'chadi.
   Kerak bo'lsa — quyidagi qatorlar boshidagi "--" ni olib, alohida Run qiling.
------------------------------------------------------------------- */
-- drop function if exists public.convert_partner_application_to_candidate cascade;
-- drop function if exists public.get_partner_public cascade;
-- drop function if exists public.submit_partner_application cascade;
-- drop table if exists public.partner_application_status_history cascade;
-- drop table if exists public.partner_application_notes cascade;
-- drop table if exists public.partner_applications cascade;
-- drop table if exists public.partner_bot_admins cascade;
-- drop table if exists public.partner_bot_settings cascade;
-- drop table if exists public.partners cascade;

commit;
