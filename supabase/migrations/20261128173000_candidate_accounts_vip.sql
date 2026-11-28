begin;
-- =====================================================================
-- Nomzod kabineti: saytda «Kirish» → login / parol → o'z ma'lumotlarini tahrirlash
-- Hisobni faqat admin yaratadi (Nomzodlar → profil → «Hisob»).
-- Parol: kirish uchun scrypt xesh + admin ko'rishi uchun shifrlangan nusxa
-- (kalit faqat serverda — SUPABASE_SERVICE_ROLE_KEY dan hosil qilinadi).
-- Jadvallarga faqat server (service role) kiradi: RLS yoqilgan, siyosat yo'q.
-- =====================================================================
create table if not exists public.candidate_accounts (
  id               uuid primary key default gen_random_uuid(),
  candidate_id     uuid not null unique references public.candidates(id) on delete cascade,
  login            text not null unique,
  password_hash    text not null,
  password_enc     text not null,
  expires_at       timestamptz not null,
  last_login_at    timestamptz,
  failed_attempts  integer not null default 0,
  locked_until     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
alter table public.candidate_accounts enable row level security;

create table if not exists public.candidate_sessions (
  token_hash  text primary key,
  account_id  uuid not null references public.candidate_accounts(id) on delete cascade,
  expires_at  timestamptz not null,
  created_at  timestamptz not null default now()
);
create index if not exists candidate_sessions_account_idx on public.candidate_sessions (account_id);
alter table public.candidate_sessions enable row level security;

-- Saytdagi (anon) va admin (authenticated) mijozlar bu jadvallarni umuman o'qiy olmaydi.
revoke all on public.candidate_accounts from anon, authenticated;
revoke all on public.candidate_sessions from anon, authenticated;
grant select, insert, update, delete on public.candidate_accounts to service_role;
grant select, insert, update, delete on public.candidate_sessions to service_role;

-- Eskirgan sessiyalarni tozalash (pg_cron bo'lsa — har kuni).
create or replace function public.cleanup_candidate_sessions() returns integer
language sql security definer set search_path = public as $$
  with d as (delete from public.candidate_sessions where expires_at < now() returning 1)
  select count(*)::int from d;
$$;
revoke execute on function public.cleanup_candidate_sessions() from anon, authenticated;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    begin
      perform cron.unschedule('candidate-sessions-cleanup');
    exception when others then null;
    end;
    perform cron.schedule('candidate-sessions-cleanup', '17 3 * * *', 'select public.cleanup_candidate_sessions()');
  end if;
end $$;


-- =====================================================================
-- VIP profil dizayni: admin «VIP» qiladi, nomzod kabinetda o'zi tanlaydi.
--   default — saytning odatiy dizayni
--   navy    — to'q ko'k | pink — to'q pushti | gold — oltin
-- Har biri kunduzgi va tungi rejimga moslashadi, matn Monospace shriftda.
-- vip_until — kabinet hisobi muddati: tugasa hisob muzlaydi va profil
-- o'zi odatiy dizaynga qaytadi (sayt shu ustunni tekshiradi).
-- =====================================================================
alter table public.candidates add column if not exists is_vip boolean not null default false;
alter table public.candidates add column if not exists vip_theme text not null default 'default';
alter table public.candidates add column if not exists vip_until timestamptz;
alter table public.candidates drop constraint if exists candidates_vip_theme_check;
update public.candidates set vip_theme = 'default' where vip_theme not in ('default','navy','pink','gold');
alter table public.candidates
  add constraint candidates_vip_theme_check check (vip_theme in ('default','navy','pink','gold'));
update public.candidates c set vip_until = a.expires_at
  from public.candidate_accounts a where a.candidate_id = c.id;

commit;
