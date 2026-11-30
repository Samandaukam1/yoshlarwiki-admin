-- =====================================================================
-- yoshlarwiki 2.0 — YoshlarWiki admin panel, Telegram bot, anketa va ariza boti
-- Supabase → SQL Editor → to'liq qo'ying → Run. Qayta ishga tushirish xavfsiz.
-- =====================================================================

-- =====================================================================
-- YoshlarWiki — ASOSIY SXEMA (admin panel ishlashi uchun)
-- Bo'sh Supabase loyihasida SQL Editor'da bir marta ishga tushiring.
-- Keyin: 20261124_telegram_bot_anketa.sql (bot va anketa).
-- Qayta ishga tushirish xavfsiz.
-- =====================================================================

create extension if not exists pgcrypto;

/* -------------------------------------------------------------------
   1. Turlar (enum)
------------------------------------------------------------------- */
do $$ begin create type public.admin_role as enum ('owner','admin','editor','viewer');
exception when duplicate_object then null; end $$;
do $$ begin create type public.age_range as enum ('14_18','19_24','25_29','35_plus');
exception when duplicate_object then null; end $$;
do $$ begin create type public.application_status as enum
  ('yangi','boglanildi','jarayonda','tasdiqlandi','rad_etildi','nomzodga_aylantirildi');
exception when duplicate_object then null; end $$;
do $$ begin create type public.candidate_status as enum ('draft','published','archived');
exception when duplicate_object then null; end $$;
do $$ begin create type public.certificate_type as enum ('mualliflik','azolik');
exception when duplicate_object then null; end $$;
do $$ begin create type public.education_level as enum
  ('orta','orta_maxsus','bakalavr','magistr','doktorantura','kurs','boshqa');
exception when duplicate_object then null; end $$;
do $$ begin create type public.gender as enum ('ayol','erkak');
exception when duplicate_object then null; end $$;
do $$ begin create type public.media_kind as enum ('image','video','document');
exception when duplicate_object then null; end $$;

/* -------------------------------------------------------------------
   2. Yordamchi funksiyalar
------------------------------------------------------------------- */
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

-- TS'dagi slugify() bilan bir xil
create or replace function public.slugify(value text) returns text
language sql immutable as $$
  select trim(both '-' from regexp_replace(
    regexp_replace(
      translate(
        regexp_replace(lower(coalesce(value, '')), '[ʻʼ‘’`´''"]', '', 'g'),
        'āáàâäãåēéèêëīíìîïōóòôöõūúùûüñçşğıžščć',
        'aaaaaaaeeeeeiiiiioooooouuuuuncsgizscc'
      ),
      '[^a-z0-9]+', '-', 'g'),
    '-{2,}', '-', 'g'));
$$;

create or replace function public.kw_to_text(arr text[]) returns text
language sql immutable as $$ select coalesce(array_to_string(arr, ' '), '') $$;

create or replace function public.normalize_uz_phone(raw text) returns text
language plpgsql immutable as $$
declare d text := regexp_replace(coalesce(raw, ''), '\D', '', 'g');
begin
  if length(d) = 9 then d := '998' || d; end if;
  if length(d) <> 12 or left(d, 3) <> '998' then return null; end if;
  return '+' || d;
end $$;

create or replace function public.normalize_telegram(raw text) returns text
language plpgsql immutable as $$
declare t text := trim(coalesce(raw, ''));
begin
  t := regexp_replace(t, '^https?://(www\.)?(t\.me|telegram\.me)/', '', 'i');
  t := regexp_replace(t, '^@+', '');
  t := regexp_replace(t, '[/?#].*$', '');
  if t !~ '^[A-Za-z][A-Za-z0-9_]{3,31}$' then return null; end if;
  return '@' || lower(t);
end $$;

create or replace function public.normalize_promo(raw text) returns text
language sql immutable as $$
  select nullif(upper(regexp_replace(trim(coalesce(raw, '')), '\s+', '', 'g')), '')
$$;

/* -------------------------------------------------------------------
   3. Adminlar
------------------------------------------------------------------- */
create table if not exists public.admin_users (
  id            uuid primary key references auth.users(id) on delete cascade,
  email         text not null unique,
  full_name     text,
  role          public.admin_role not null default 'editor',
  is_active     boolean not null default true,
  last_seen_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
drop trigger if exists admin_users_touch on public.admin_users;
create trigger admin_users_touch before update on public.admin_users
  for each row execute function public.touch_updated_at();

-- RLS ichida ishlatiladi — security definer (rekursiya bo'lmasin)
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_users where id = auth.uid() and is_active)
$$;

create or replace function public.can_write() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.admin_users
    where id = auth.uid() and is_active and role in ('owner','admin','editor')
  )
$$;

/* -------------------------------------------------------------------
   4. Lug'atlar: hududlar, kategoriyalar
------------------------------------------------------------------- */
create table if not exists public.regions (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  slug        text not null unique,
  is_active   boolean not null default true,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.categories (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,
  slug             text not null unique,
  description      text,
  icon             text not null default 'briefcase',
  is_active        boolean not null default true,
  sort_order       integer not null default 0,
  seo_title        text,
  seo_description  text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

/* -------------------------------------------------------------------
   5. Nomzodlar
------------------------------------------------------------------- */
create table if not exists public.candidates (
  id                   uuid primary key default gen_random_uuid(),
  full_name            text not null,
  slug                 text not null unique,
  status               public.candidate_status not null default 'draft',
  title                text,
  tagline              text,
  intro                text,
  about                text,
  portrait_url         text,
  portrait_alt         text,
  video_url            text,
  birth_date           date,
  birth_place          text,
  gender               public.gender,
  specialization       text,
  direction            text,
  activity_field       text,
  region_id            uuid references public.regions(id) on delete set null,
  primary_category_id  uuid references public.categories(id) on delete set null,
  years_experience     integer,
  projects_count       integer,
  is_featured          boolean not null default false,
  sort_order           integer not null default 0,
  view_count           integer not null default 0,
  seo_title            text,
  seo_description      text,
  og_title             text,
  og_description       text,
  og_image_url         text,
  canonical_url        text,
  keywords             text[] not null default '{}',
  no_index             boolean not null default false,
  search_vector        tsvector generated always as (
    to_tsvector('simple',
      coalesce(full_name, '') || ' ' || coalesce(title, '') || ' ' ||
      coalesce(specialization, '') || ' ' || coalesce(direction, '') || ' ' ||
      coalesce(activity_field, '') || ' ' || public.kw_to_text(keywords))
  ) stored,
  published_at         timestamptz,
  created_by           uuid references public.admin_users(id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index if not exists candidates_status_idx on public.candidates (status);
create index if not exists candidates_search_idx on public.candidates using gin (search_vector);

create table if not exists public.candidate_categories (
  candidate_id  uuid not null references public.candidates(id) on delete cascade,
  category_id   uuid not null references public.categories(id) on delete cascade,
  primary key (candidate_id, category_id)
);

create table if not exists public.candidate_education (
  id            uuid primary key default gen_random_uuid(),
  candidate_id  uuid not null references public.candidates(id) on delete cascade,
  institution   text not null,
  degree        text,
  level         public.education_level,
  start_year    integer,
  end_year      integer,
  is_current    boolean not null default false,
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now()
);

create table if not exists public.candidate_experience (
  id            uuid primary key default gen_random_uuid(),
  candidate_id  uuid not null references public.candidates(id) on delete cascade,
  year_label    text not null,
  title         text not null,
  subtitle      text,
  description   text,
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now()
);

create table if not exists public.candidate_achievements (
  id            uuid primary key default gen_random_uuid(),
  candidate_id  uuid not null references public.candidates(id) on delete cascade,
  title         text not null,
  description   text,
  year          integer,
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now()
);

create table if not exists public.candidate_projects (
  id            uuid primary key default gen_random_uuid(),
  candidate_id  uuid not null references public.candidates(id) on delete cascade,
  title         text not null,
  description   text,
  image_url     text,
  url           text,
  is_active     boolean not null default true,
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.candidate_social_links (
  id            uuid primary key default gen_random_uuid(),
  candidate_id  uuid not null references public.candidates(id) on delete cascade,
  platform      text not null,
  url           text not null,
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now()
);

create table if not exists public.candidate_media (
  id            uuid primary key default gen_random_uuid(),
  candidate_id  uuid not null references public.candidates(id) on delete cascade,
  kind          public.media_kind not null default 'image',
  url           text not null,
  alt           text,
  caption       text,
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now()
);

create table if not exists public.hero_portraits (
  id            uuid primary key default gen_random_uuid(),
  candidate_id  uuid references public.candidates(id) on delete set null,
  image_url     text not null,
  alt           text,
  is_active     boolean not null default true,
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

/* -------------------------------------------------------------------
   6. Arizalar (CRM)
------------------------------------------------------------------- */
create table if not exists public.promocodes (
  id           uuid primary key default gen_random_uuid(),
  code         text not null unique,
  label        text,
  is_active    boolean not null default true,
  usage_count  integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table if not exists public.applications (
  id                      uuid primary key default gen_random_uuid(),
  full_name               text not null,
  phone                   text not null,
  telegram                text not null,
  gender                  public.gender not null,
  age_range               public.age_range not null,
  promo_code              text,
  source                  text not null default 'website',
  status                  public.application_status not null default 'yangi',
  assigned_to             uuid references public.admin_users(id) on delete set null,
  contacted_at            timestamptz,
  converted_candidate_id  uuid references public.candidates(id) on delete set null,
  ip_hash                 text,
  user_agent              text,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);
create index if not exists applications_status_idx on public.applications (status);
create index if not exists applications_created_idx on public.applications (created_at desc);

create table if not exists public.application_notes (
  id              uuid primary key default gen_random_uuid(),
  application_id  uuid not null references public.applications(id) on delete cascade,
  author_id       uuid references public.admin_users(id) on delete set null default auth.uid(),
  body            text not null,
  created_at      timestamptz not null default now()
);

create table if not exists public.application_status_history (
  id              uuid primary key default gen_random_uuid(),
  application_id  uuid not null references public.applications(id) on delete cascade,
  from_status     public.application_status,
  to_status       public.application_status not null,
  changed_by      uuid references public.admin_users(id) on delete set null,
  created_at      timestamptz not null default now()
);

-- Holat o'zgarsa tarixga yoziladi
create or replace function public.log_application_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status then
    insert into public.application_status_history (application_id, from_status, to_status, changed_by)
    values (new.id, old.status, new.status,
            (select id from public.admin_users where id = auth.uid()));
    if new.status = 'boglanildi' and new.contacted_at is null then
      new.contacted_at := now();
    end if;
  end if;
  return new;
end $$;

drop trigger if exists applications_status_log on public.applications;
create trigger applications_status_log before update on public.applications
  for each row execute function public.log_application_status();

/* -------------------------------------------------------------------
   7. Sozlamalar va sertifikatlar
------------------------------------------------------------------- */
create table if not exists public.site_settings (
  key         text primary key,
  value       jsonb not null default '{}'::jsonb,
  is_public   boolean not null default false,
  updated_at  timestamptz not null default now(),
  updated_by  uuid references public.admin_users(id) on delete set null
);

create table if not exists public.certificates (
  id              uuid primary key default gen_random_uuid(),
  code            text not null unique
                  default ('YW-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))),
  type            public.certificate_type not null,
  candidate_id    uuid references public.candidates(id) on delete set null,
  recipient_name  text not null,
  issued_on       date not null default current_date,
  is_revoked      boolean not null default false,
  revoked_at      timestamptz,
  created_by      uuid references public.admin_users(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

/* updated_at triggerlari */
do $$
declare t text;
begin
  foreach t in array array['regions','categories','candidates','candidate_projects',
                           'hero_portraits','promocodes','applications','certificates']
  loop
    execute format('drop trigger if exists %I_touch on public.%I', t, t);
    execute format('create trigger %I_touch before update on public.%I
                    for each row execute function public.touch_updated_at()', t, t);
  end loop;
end $$;

/* -------------------------------------------------------------------
   8. RPC funksiyalar
------------------------------------------------------------------- */

-- Saytdagi ariza formasi (anon chaqiradi)
create or replace function public.submit_application(
  p_full_name text, p_phone text, p_telegram text, p_gender text, p_age_range text,
  p_promo_code text default null, p_ip_hash text default null, p_user_agent text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_phone text := public.normalize_uz_phone(p_phone);
  v_tg    text := public.normalize_telegram(p_telegram);
  v_promo text := public.normalize_promo(p_promo_code);
  v_id    uuid;
begin
  if length(trim(coalesce(p_full_name, ''))) < 3 then
    return jsonb_build_object('ok', false, 'error', 'full_name');
  end if;
  if v_phone is null then return jsonb_build_object('ok', false, 'error', 'phone'); end if;
  if v_tg is null then return jsonb_build_object('ok', false, 'error', 'telegram'); end if;
  if p_gender not in ('ayol','erkak') then return jsonb_build_object('ok', false, 'error', 'gender'); end if;
  if p_age_range not in ('14_18','19_24','25_29','35_plus') then
    return jsonb_build_object('ok', false, 'error', 'age_range');
  end if;

  -- Bir xil raqamdan 10 daqiqada qayta yuborishni cheklash
  if exists (select 1 from public.applications
             where phone = v_phone and created_at > now() - interval '10 minutes') then
    return jsonb_build_object('ok', false, 'error', 'duplicate');
  end if;

  if v_promo is not null then
    update public.promocodes set usage_count = usage_count + 1
    where code = v_promo and is_active;
    if not found then v_promo := null; end if;
  end if;

  insert into public.applications (full_name, phone, telegram, gender, age_range, promo_code, ip_hash, user_agent)
  values (trim(p_full_name), v_phone, v_tg, p_gender::public.gender, p_age_range::public.age_range,
          v_promo, p_ip_hash, left(p_user_agent, 400))
  returning id into v_id;

  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- Arizani nomzod qoralamasiga aylantirish
create or replace function public.convert_application_to_candidate(p_application_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  app   public.applications;
  root  text;
  v_slug text;
  n     integer := 1;
  v_id  uuid;
begin
  if not public.can_write() then return jsonb_build_object('ok', false, 'error', 'Ruxsat yoʻq.'); end if;

  select * into app from public.applications where id = p_application_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'Ariza topilmadi.'); end if;

  if app.converted_candidate_id is not null then
    return jsonb_build_object('ok', true, 'already', true, 'candidate_id', app.converted_candidate_id);
  end if;

  root := coalesce(nullif(public.slugify(app.full_name), ''), 'nomzod');
  v_slug := root;
  while exists (select 1 from public.candidates where slug = v_slug) loop
    n := n + 1;
    v_slug := root || '-' || n;
  end loop;

  insert into public.candidates (full_name, slug, gender, status, created_by)
  values (app.full_name, v_slug, app.gender, 'draft', auth.uid())
  returning id into v_id;

  insert into public.candidate_social_links (candidate_id, platform, url)
  values (v_id, 'telegram', 'https://t.me/' || ltrim(app.telegram, '@'));

  update public.applications
  set status = 'nomzodga_aylantirildi', converted_candidate_id = v_id
  where id = app.id;

  return jsonb_build_object('ok', true, 'already', false, 'candidate_id', v_id);
end $$;

-- Boshqaruv paneli statistikasi
create or replace function public.get_admin_stats() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'candidates_total',     (select count(*) from candidates),
    'candidates_published', (select count(*) from candidates where status = 'published'),
    'candidates_draft',     (select count(*) from candidates where status = 'draft'),
    'candidates_archived',  (select count(*) from candidates where status = 'archived'),
    'applications_total',   (select count(*) from applications),
    'applications_new',     (select count(*) from applications where status = 'yangi'),
    'applications_today',   (select count(*) from applications where created_at >= date_trunc('day', now())),
    'applications_week',    (select count(*) from applications where created_at >= now() - interval '7 days'),
    'categories_total',     (select count(*) from categories),
    'by_status', coalesce((select jsonb_object_agg(status::text, c)
                           from (select status, count(*) c from applications group by status) s), '{}'::jsonb),
    'recent_applications', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.created_at desc)
      from (select id, full_name, phone, telegram, gender, age_range, promo_code, status, created_at
            from applications order by created_at desc limit 8) r), '[]'::jsonb)
  );
end $$;

-- Sayt uchun umumiy statistika
create or replace function public.get_public_stats() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'candidates', (select count(*) from candidates where status = 'published'),
    'categories', (select count(*) from categories where is_active),
    'regions',    (select count(distinct region_id) from candidates where status = 'published')
  )
$$;

-- Sertifikatni kod bo'yicha tekshirish (ommaviy)
create or replace function public.get_certificate(p_code text) returns jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(x) from (
    select c.code, c.type, c.recipient_name, c.issued_on, c.is_revoked,
           cand.slug as candidate_slug, cand.full_name as candidate_name, cand.portrait_url
    from certificates c
    left join candidates cand on cand.id = c.candidate_id and cand.status = 'published'
    where upper(c.code) = upper(trim(p_code))
  ) x
$$;

create or replace function public.increment_candidate_view(p_slug text) returns void
language sql security definer set search_path = public as $$
  update candidates set view_count = view_count + 1 where slug = p_slug and status = 'published'
$$;

-- Oddiy qidiruv (sayt uchun)
create or replace function public.quick_search(p_query text, p_limit integer default 8) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from (
    select id, full_name, slug, title, portrait_url
    from candidates
    where status = 'published'
      and (full_name ilike '%' || p_query || '%' or title ilike '%' || p_query || '%'
           or search_vector @@ plainto_tsquery('simple', p_query))
    order by is_featured desc, sort_order, full_name
    limit least(greatest(p_limit, 1), 30)
  ) r
$$;

/* -------------------------------------------------------------------
   9. RLS — xavfsizlik qoidalari
------------------------------------------------------------------- */
do $$
declare t text;
begin
  foreach t in array array[
    'admin_users','regions','categories','candidates','candidate_categories','candidate_education',
    'candidate_experience','candidate_achievements','candidate_projects','candidate_social_links',
    'candidate_media','hero_portraits','promocodes','applications','application_notes',
    'application_status_history','site_settings','certificates']
  loop
    execute format('alter table public.%I enable row level security', t);
    -- adminlar hammasini o'qiydi
    execute format('drop policy if exists %I_admin_read on public.%I', t, t);
    execute format('create policy %I_admin_read on public.%I for select to authenticated using (public.is_admin())', t, t);
  end loop;

  -- yozish: owner/admin/editor (admin_users bundan mustasno)
  foreach t in array array[
    'regions','categories','candidates','candidate_categories','candidate_education',
    'candidate_experience','candidate_achievements','candidate_projects','candidate_social_links',
    'candidate_media','hero_portraits','promocodes','applications','application_notes',
    'application_status_history','site_settings','certificates']
  loop
    execute format('drop policy if exists %I_admin_write on public.%I', t, t);
    execute format('create policy %I_admin_write on public.%I for all to authenticated
                    using (public.can_write()) with check (public.can_write())', t, t);
  end loop;

  -- nomzod bo'limlari: nashr etilgan nomzodnikini hamma ko'radi
  foreach t in array array['candidate_education','candidate_experience','candidate_achievements',
                           'candidate_projects','candidate_social_links','candidate_media',
                           'candidate_categories']
  loop
    execute format('drop policy if exists %I_public_read on public.%I', t, t);
    execute format('create policy %I_public_read on public.%I for select to anon, authenticated
                    using (exists (select 1 from public.candidates c
                                   where c.id = candidate_id and c.status = ''published''))', t, t);
  end loop;
end $$;

-- admin_users: o'zini o'qiy oladi (login tekshiruvi), boshqaruv — faqat owner/admin
drop policy if exists admin_users_self_read on public.admin_users;
create policy admin_users_self_read on public.admin_users
  for select to authenticated using (id = auth.uid());
drop policy if exists admin_users_self_update on public.admin_users;
create policy admin_users_self_update on public.admin_users
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create or replace function public.is_owner_or_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_users
                 where id = auth.uid() and is_active and role in ('owner','admin'))
$$;

drop policy if exists admin_users_manage on public.admin_users;
create policy admin_users_manage on public.admin_users
  for all to authenticated
  using (public.is_owner_or_admin())
  with check (public.is_owner_or_admin());

-- ommaviy o'qish
drop policy if exists candidates_public_read on public.candidates;
create policy candidates_public_read on public.candidates
  for select to anon, authenticated using (status = 'published');
drop policy if exists categories_public_read on public.categories;
create policy categories_public_read on public.categories
  for select to anon, authenticated using (is_active);
drop policy if exists regions_public_read on public.regions;
create policy regions_public_read on public.regions
  for select to anon, authenticated using (is_active);
drop policy if exists hero_public_read on public.hero_portraits;
create policy hero_public_read on public.hero_portraits
  for select to anon, authenticated using (is_active);
drop policy if exists settings_public_read on public.site_settings;
create policy settings_public_read on public.site_settings
  for select to anon, authenticated using (is_public);

grant execute on function public.submit_application(text,text,text,text,text,text,text,text) to anon, authenticated;
grant execute on function public.get_public_stats() to anon, authenticated;
grant execute on function public.get_certificate(text) to anon, authenticated;
grant execute on function public.increment_candidate_view(text) to anon, authenticated;
grant execute on function public.quick_search(text, integer) to anon, authenticated;

/* -------------------------------------------------------------------
   10. Storage bucketlari
------------------------------------------------------------------- */
insert into storage.buckets (id, name, public) values
  ('portraits', 'portraits', true),
  ('projects',  'projects',  true),
  ('media',     'media',     true),
  ('og',        'og',        true)
on conflict (id) do nothing;

drop policy if exists yw_storage_admin_insert on storage.objects;
create policy yw_storage_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id in ('portraits','projects','media','og') and public.can_write());
drop policy if exists yw_storage_admin_update on storage.objects;
create policy yw_storage_admin_update on storage.objects for update to authenticated
  using (bucket_id in ('portraits','projects','media','og') and public.can_write());
drop policy if exists yw_storage_admin_delete on storage.objects;
create policy yw_storage_admin_delete on storage.objects for delete to authenticated
  using (bucket_id in ('portraits','projects','media','og') and public.can_write());
drop policy if exists yw_storage_admin_list on storage.objects;
create policy yw_storage_admin_list on storage.objects for select to authenticated
  using (bucket_id in ('portraits','projects','media','og') and public.is_admin());

/* -------------------------------------------------------------------
   11. Boshlang'ich ma'lumotlar
------------------------------------------------------------------- */
insert into public.site_settings (key, value, is_public) values
  ('seo_defaults', jsonb_build_object(
      'site_name', 'YoshlarWiki',
      'title', 'YoshlarWiki — Oʻzbekiston yoshlari ensiklopediyasi',
      'description', 'Oʻzbekistonning iqtidorli yoshlari, ularning yutuqlari va loyihalari haqida maʼlumotlar.',
      'keywords', jsonb_build_array('YoshlarWiki','yoshlar','iqtidorli yoshlar'),
      'og_image', ''), true),
  ('contacts', jsonb_build_object('email','', 'telegram','', 'instagram','', 'youtube',''), true),
  ('about', '{}'::jsonb, true),
  ('certificate', '{}'::jsonb, false),
  ('portrait_prompt', jsonb_build_object('prompt', ''), false)
on conflict (key) do nothing;

insert into public.regions (name, slug, sort_order) values
  ('Toshkent shahri','toshkent-shahri',1), ('Toshkent viloyati','toshkent-viloyati',2),
  ('Andijon','andijon',3), ('Buxoro','buxoro',4), ('Fargʻona','fargona',5), ('Jizzax','jizzax',6),
  ('Xorazm','xorazm',7), ('Namangan','namangan',8), ('Navoiy','navoiy',9),
  ('Qashqadaryo','qashqadaryo',10), ('Samarqand','samarqand',11), ('Sirdaryo','sirdaryo',12),
  ('Surxondaryo','surxondaryo',13), ('Qoraqalpogʻiston','qoraqalpogiston',14)
on conflict (slug) do nothing;

-- =====================================================================
-- BIRINCHI ADMINNI QO'SHISH:
-- 1) Supabase → Authentication → Users → Add user → email + parol
--    ("Auto Confirm User" belgisini qo'ying).
-- 2) Quyidagi qatorda emailni o'zingiznikiga almashtirib ishga tushiring:
--
-- insert into public.admin_users (id, email, full_name, role)
-- select id, email, 'Bosh admin', 'owner' from auth.users where email = 'SIZNING@EMAIL.uz'
-- on conflict (id) do update set role = 'owner', is_active = true;
-- =====================================================================


-- =====================================================================
-- YoshlarWiki — Telegram bot va anketa tizimi
-- Mustaqil versiya: asosiy jadvallar (candidates, admin_users) bo'lmasa ham ishlaydi.
-- Qayta ishga tushirish xavfsiz.
-- =====================================================================

-- 1. Turlar
do $$ begin
  create type public.gender as enum ('ayol', 'erkak');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.anketa_status as enum (
    'toldirilmoqda', 'yuborildi', 'tasdiqlandi', 'nashr_etildi', 'rad_etildi'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.anketa_payment as enum ('yoq', 'kutilmoqda', 'tolandi', 'tolanmadi');
exception when duplicate_object then null; end $$;

-- 2. Nomzodlarga jins ustuni (jadval bo'lsa)
do $$ begin
  if to_regclass('public.candidates') is not null then
    alter table public.candidates add column if not exists gender public.gender;
  end if;
end $$;

-- 3. Bot sozlamalari (faqat service role o'qiydi)
create table if not exists public.bot_settings (
  id              smallint primary key default 1 check (id = 1),
  bot_token       text,
  bot_username    text,
  webhook_secret  text,
  webhook_url     text,
  link_ttl_hours  integer not null default 24 check (link_ttl_hours between 1 and 720),
  connected_at    timestamptz,
  updated_at      timestamptz not null default now(),
  updated_by      uuid
);
insert into public.bot_settings (id) values (1) on conflict (id) do nothing;
alter table public.bot_settings enable row level security;

-- 4. Telegram adminlar
create table if not exists public.bot_admins (
  id                 uuid primary key default gen_random_uuid(),
  full_name          text not null,
  telegram_username  text unique,
  telegram_id        bigint unique,
  chat_id            bigint,
  is_active          boolean not null default true,
  state              jsonb not null default '{}'::jsonb,
  last_seen_at       timestamptz,
  created_by         uuid,
  created_at         timestamptz not null default now(),
  constraint bot_admins_identity check (telegram_username is not null or telegram_id is not null)
);
alter table public.bot_admins enable row level security;

-- 5. Anketalar
create table if not exists public.anketalar (
  id                     uuid primary key default gen_random_uuid(),
  full_name              text not null,
  gender                 public.gender not null,
  status                 public.anketa_status not null default 'toldirilmoqda',
  answers                jsonb not null default '{}'::jsonb,
  answers_fixed          jsonb,
  seo                    jsonb,
  photo_url              text,
  photo_path             text,
  current_step           integer not null default 0,
  expires_at             timestamptz not null,
  opened_at              timestamptz,
  last_activity_at       timestamptz,
  submitted_at           timestamptz,
  approved_at            timestamptz,
  published_at           timestamptz,
  payment_status         public.anketa_payment not null default 'yoq',
  payment_requested_at   timestamptz,
  payment_confirmed_at   timestamptz,
  payment_confirmed_by   text,
  candidate_id           uuid,
  created_by_bot_admin   uuid references public.bot_admins(id) on delete set null,
  created_by_admin       uuid,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
create index if not exists anketalar_status_idx on public.anketalar (status);
create index if not exists anketalar_created_idx on public.anketalar (created_at desc);
alter table public.anketalar enable row level security;

-- 6. Bir martalik havolalar (yuborilgach / muddati tugagach o'chiriladi)
create table if not exists public.anketa_links (
  token       text primary key,
  anketa_id   uuid not null unique references public.anketalar(id) on delete cascade,
  expires_at  timestamptz not null,
  created_at  timestamptz not null default now()
);
alter table public.anketa_links enable row level security;

-- 7. Admin panel uchun RLS siyosatlari (is_admin / can_write funksiyalari bo'lsa)
do $$ begin
  if to_regprocedure('public.is_admin()') is not null
     and to_regprocedure('public.can_write()') is not null then

    drop policy if exists bot_admins_select on public.bot_admins;
    create policy bot_admins_select on public.bot_admins
      for select to authenticated using (public.is_admin());
    drop policy if exists bot_admins_write on public.bot_admins;
    create policy bot_admins_write on public.bot_admins
      for all to authenticated using (public.can_write()) with check (public.can_write());

    drop policy if exists anketalar_select on public.anketalar;
    create policy anketalar_select on public.anketalar
      for select to authenticated using (public.is_admin());
    drop policy if exists anketalar_write on public.anketalar;
    create policy anketalar_write on public.anketalar
      for all to authenticated using (public.can_write()) with check (public.can_write());

    drop policy if exists anketa_links_select on public.anketa_links;
    create policy anketa_links_select on public.anketa_links
      for select to authenticated using (public.is_admin());
    drop policy if exists anketa_links_delete on public.anketa_links;
    create policy anketa_links_delete on public.anketa_links
      for delete to authenticated using (public.can_write());
  else
    raise notice 'is_admin()/can_write() topilmadi — RLS siyosatlari keyinroq qoʻshiladi (asosiy sxemadan soʻng shu faylni qayta ishga tushiring).';
  end if;
end $$;

-- 8. updated_at avtomatik
create or replace function public.touch_anketa() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists anketalar_touch on public.anketalar;
create trigger anketalar_touch before update on public.anketalar
  for each row execute function public.touch_anketa();

-- 9. Muddati o'tgan havolalarni tozalash
create or replace function public.cleanup_expired_anketa_links() returns integer
language sql security definer set search_path = public as $$
  with d as (delete from public.anketa_links where expires_at < now() returning 1)
  select count(*)::int from d;
$$;

-- 9a. Muddati o'tgan havolalar AVTOMATIK o'chiriladi: har 15 daqiqada (pg_cron).
--     pg_cron yoqib bo'lmasa ham fayl xatosiz ishlaydi — admin panel ham
--     har yangi havola / Anketalar sahifasi ochilganda tozalaydi.
do $$ begin
  begin
    create extension if not exists pg_cron;
  exception when others then
    raise notice 'pg_cron yoqilmadi: %', sqlerrm;
  end;
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    begin
      perform cron.unschedule('anketa-links-cleanup');
    exception when others then null;
    end;
    perform cron.schedule('anketa-links-cleanup', '*/15 * * * *', 'select public.cleanup_expired_anketa_links()');
  end if;
end $$;
select public.cleanup_expired_anketa_links();

-- 10. Rasmlar uchun ommaviy bucket (yo'q bo'lsa yaratiladi)
insert into storage.buckets (id, name, public)
values ('portraits', 'portraits', true)
on conflict (id) do nothing;

/* -------------------------------------------------------------------
   12. Data API ruxsatlari (yangi Supabase loyihalarida avtomatik berilmaydi)
   Xavfsizlikni RLS siyosatlari ta'minlaydi.
------------------------------------------------------------------- */
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant select on all tables in schema public to anon;
grant usage, select on all sequences in schema public to anon, authenticated, service_role;
grant execute on all functions in schema public to anon, authenticated, service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges in schema public grant select on tables to anon;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;


-- =====================================================================
-- Profil rangi, kanalga post, oq fonli rasm
-- =====================================================================

-- Nomzod profili rangi (pastda «standard» ham qo'shiladi)
alter table public.candidates
  add column if not exists theme_color text not null default 'blue';
do $$ begin
  alter table public.candidates
    add constraint candidates_theme_color_check check (theme_color in ('blue','pink','gold'));
exception when duplicate_object then null; end $$;

-- Anketa: oq fonli post rasmi, profil va Telegram post havolalari
alter table public.anketalar add column if not exists photo_white_url text;
alter table public.anketalar add column if not exists profile_url text;
alter table public.anketalar add column if not exists post_url text;

-- Bot: kanal va post ostidagi havolalar
alter table public.bot_settings add column if not exists channel text;
alter table public.bot_settings add column if not exists instagram_url text;
alter table public.bot_settings add column if not exists telegram_url text;
alter table public.bot_settings add column if not exists apply_url text;   -- postdagi «ariza qoldiring» havolasi


-- =====================================================================
-- Shablonli Telegram post rasmi va Ariza boshqaruv boti
-- =====================================================================

-- Anketa: shablon asosidagi post rasmi (kanalga shu rasm ketadi)
alter table public.anketalar add column if not exists post_image_url text;

-- Ariza boshqaruv boti sozlamalari (faqat service role o'qiydi — token maxfiy)
create table if not exists public.ariza_bot_settings (
  id              smallint primary key default 1 check (id = 1),
  bot_token       text,
  bot_username    text,
  webhook_secret  text,
  webhook_url     text,
  connected_at    timestamptz,
  updated_at      timestamptz not null default now(),
  updated_by      uuid
);
insert into public.ariza_bot_settings (id) values (1) on conflict (id) do nothing;
alter table public.ariza_bot_settings enable row level security;

-- Ariza boti adminlari — faqat Telegram ID orqali taniladi
create table if not exists public.ariza_bot_admins (
  id                 uuid primary key default gen_random_uuid(),
  full_name          text not null,
  telegram_id        bigint not null unique,
  telegram_username  text,
  chat_id            bigint,
  is_active          boolean not null default true,
  state              jsonb not null default '{}'::jsonb,
  last_seen_at       timestamptz,
  created_by         uuid,
  created_at         timestamptz not null default now()
);
alter table public.ariza_bot_admins enable row level security;

do $$ begin
  if to_regprocedure('public.is_admin()') is not null
     and to_regprocedure('public.can_write()') is not null then
    drop policy if exists ariza_bot_admins_select on public.ariza_bot_admins;
    create policy ariza_bot_admins_select on public.ariza_bot_admins
      for select to authenticated using (public.is_admin());
    drop policy if exists ariza_bot_admins_write on public.ariza_bot_admins;
    create policy ariza_bot_admins_write on public.ariza_bot_admins
      for all to authenticated using (public.can_write()) with check (public.can_write());
  end if;
end $$;

grant select, insert, update, delete on public.ariza_bot_settings, public.ariza_bot_admins to authenticated, service_role;

-- Profil rangi: standart (saytning o'z foni) / och ko'k / och pushti / gold.
-- Faqat profil sahifasining orqa foni o'zgaradi.
-- Birinchi marta ishga tushganda barcha mavjud profillar «Standart» bo'ladi.
-- Faylni keyin qayta ishga tushirsangiz, tanlangan ranglar o'zgarmaydi.
do $$ begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'candidates_theme_color_check'
      and pg_get_constraintdef(oid) like '%standard%'
  ) then
    alter table public.candidates drop constraint if exists candidates_theme_color_check;
    update public.candidates set theme_color = 'standard';
    alter table public.candidates
      add constraint candidates_theme_color_check check (theme_color in ('standard','blue','pink','gold'));
  end if;
end $$;
alter table public.candidates alter column theme_color set default 'standard';

-- Profil foni (rasm): standart / ko'k / oltin (gold) / pushti.
-- Admin panel → Nomzodlar → profil → «Profil foni». Tanlangan rang saqlanadi,
-- faylni qayta ishga tushirsangiz o'zgarmaydi.
alter table public.candidates drop constraint if exists candidates_theme_color_check;
alter table public.candidates
  add constraint candidates_theme_color_check check (theme_color in ('standard','blue','pink','gold'));
alter table public.candidates alter column theme_color set default 'standard';
-- Sayt shu manzildagi rasmni profilning tepa qismiga (hero) fon qilib qo'yadi.
alter table public.candidates add column if not exists profile_bg_url text;

-- Nomzodlar ro'yxatidan kanalga yuborilgan post (ommaviy yuborish)
alter table public.candidates add column if not exists post_url text;
alter table public.candidates add column if not exists post_image_url text;
alter table public.candidates add column if not exists posted_at timestamptz;


-- =====================================================================
-- Profil ko'rishlari: har bir ochilish / yangilash (F5) = +1
-- Funksiya yangi sonni qaytaradi — sayt uni darhol ko'rsatadi.
-- Ko'rish soni oshganda «Yangilangan» vaqti o'zgarmaydi.
-- =====================================================================
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  -- Faqat view_count o'zgargan bo'lsa — updated_at tegmaydi.
  if (to_jsonb(new) - 'view_count' - 'updated_at') = (to_jsonb(old) - 'view_count' - 'updated_at') then
    return new;
  end if;
  new.updated_at := now();
  return new;
end $$;

drop function if exists public.increment_candidate_view(text);
create function public.increment_candidate_view(p_slug text) returns integer
language sql security definer set search_path = public as $$
  update candidates set view_count = view_count + 1
  where slug = p_slug and status = 'published'
  returning view_count
$$;
grant execute on function public.increment_candidate_view(text) to anon, authenticated;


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


-- =====================================================================
-- HAMKOR bo'limi: hamkorlar (yoshlarwiki.uz/hamkor/<slug>), ulardan
-- kelgan arizalar (alohida CRM) va hamkor arizalari boti.
-- Asosiy «applications» jadvaliga tegilmaydi. Qayta ishga tushirish xavfsiz.
-- =====================================================================

-- Hamkorlar
create table if not exists public.partners (
  id          uuid primary key default gen_random_uuid(),
  full_name   text not null,
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  is_active   boolean not null default true,
  created_by  uuid references public.admin_users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Hamkor havolasidan kelgan arizalar (asosiy arizalar bilan bir xil maydonlar)
create table if not exists public.partner_applications (
  id                      uuid primary key default gen_random_uuid(),
  partner_id              uuid references public.partners(id) on delete cascade,
  partner_name            text not null,
  partner_slug            text not null,
  full_name               text not null,
  phone                   text not null,
  telegram                text not null,
  gender                  public.gender not null,
  age_range               public.age_range not null,
  status                  public.application_status not null default 'yangi',
  contacted_at            timestamptz,
  converted_candidate_id  uuid references public.candidates(id) on delete set null,
  ip_hash                 text,
  user_agent              text,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);
-- Hamkor o'chirilsa — uning arizalari ham o'chadi (eski versiyadan yangilash uchun).
alter table public.partner_applications drop constraint if exists partner_applications_partner_id_fkey;
alter table public.partner_applications
  add constraint partner_applications_partner_id_fkey
  foreign key (partner_id) references public.partners(id) on delete cascade;
alter table public.partner_applications add column if not exists promo_code text;
create index if not exists partner_applications_partner_idx on public.partner_applications (partner_id);
create index if not exists partner_applications_status_idx on public.partner_applications (status);
create index if not exists partner_applications_created_idx on public.partner_applications (created_at desc);

create table if not exists public.partner_application_notes (
  id              uuid primary key default gen_random_uuid(),
  application_id  uuid not null references public.partner_applications(id) on delete cascade,
  author_id       uuid references public.admin_users(id) on delete set null default auth.uid(),
  body            text not null,
  created_at      timestamptz not null default now()
);

create table if not exists public.partner_application_status_history (
  id              uuid primary key default gen_random_uuid(),
  application_id  uuid not null references public.partner_applications(id) on delete cascade,
  from_status     public.application_status,
  to_status       public.application_status not null,
  changed_by      uuid references public.admin_users(id) on delete set null,
  created_at      timestamptz not null default now()
);

create or replace function public.log_partner_application_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status then
    insert into public.partner_application_status_history (application_id, from_status, to_status, changed_by)
    values (new.id, old.status, new.status,
            (select id from public.admin_users where id = auth.uid()));
    if new.status = 'boglanildi' and new.contacted_at is null then
      new.contacted_at := now();
    end if;
  end if;
  return new;
end $$;

drop trigger if exists partner_applications_status_log on public.partner_applications;
create trigger partner_applications_status_log before update on public.partner_applications
  for each row execute function public.log_partner_application_status();

drop trigger if exists partners_touch on public.partners;
create trigger partners_touch before update on public.partners
  for each row execute function public.touch_updated_at();
drop trigger if exists partner_applications_touch on public.partner_applications;
create trigger partner_applications_touch before update on public.partner_applications
  for each row execute function public.touch_updated_at();

-- Hamkor boti sozlamalari (token maxfiy — faqat service role o'qiydi)
create table if not exists public.partner_bot_settings (
  id              smallint primary key default 1 check (id = 1),
  bot_token       text,
  bot_username    text,
  webhook_secret  text,
  webhook_url     text,
  connected_at    timestamptz,
  updated_at      timestamptz not null default now(),
  updated_by      uuid
);
insert into public.partner_bot_settings (id) values (1) on conflict (id) do nothing;

-- Hamkor boti adminlari — faqat Telegram ID orqali. partner_id bo'lsa — faqat o'sha hamkor arizalari.
create table if not exists public.partner_bot_admins (
  id                 uuid primary key default gen_random_uuid(),
  full_name          text not null,
  telegram_id        bigint not null unique,
  telegram_username  text,
  partner_id         uuid references public.partners(id) on delete cascade,
  chat_id            bigint,
  is_active          boolean not null default true,
  state              jsonb not null default '{}'::jsonb,
  last_seen_at       timestamptz,
  created_by         uuid,
  created_at         timestamptz not null default now()
);

-- RLS
alter table public.partners enable row level security;
alter table public.partner_applications enable row level security;
alter table public.partner_application_notes enable row level security;
alter table public.partner_application_status_history enable row level security;
alter table public.partner_bot_settings enable row level security;
alter table public.partner_bot_admins enable row level security;

do $$
declare t text;
begin
  foreach t in array array['partners','partner_applications','partner_application_notes',
                           'partner_application_status_history','partner_bot_admins']
  loop
    execute format('drop policy if exists %I_admin_read on public.%I', t, t);
    execute format('create policy %I_admin_read on public.%I for select to authenticated using (public.is_admin())', t, t);
    execute format('drop policy if exists %I_admin_write on public.%I', t, t);
    execute format('create policy %I_admin_write on public.%I for all to authenticated
                    using (public.can_write()) with check (public.can_write())', t, t);
  end loop;
end $$;

grant select, insert, update, delete on
  public.partners, public.partner_applications, public.partner_application_notes,
  public.partner_application_status_history, public.partner_bot_admins
  to authenticated, service_role;
grant select, insert, update, delete on public.partner_bot_settings to service_role;
revoke all on public.partner_bot_settings from anon, authenticated;
revoke all on public.partner_bot_admins from anon;
revoke all on public.partner_applications, public.partner_application_notes,
              public.partner_application_status_history from anon;

-- Ommaviy: hamkor sahifasi uchun faqat ism (anon chaqira oladi)
create or replace function public.get_partner_public(p_slug text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', id, 'full_name', full_name, 'slug', slug)
  from public.partners where slug = lower(trim(p_slug)) and is_active
$$;

-- Ommaviy: hamkor havolasidagi ariza formasi (anon chaqiradi)
drop function if exists public.submit_partner_application(text,text,text,text,text,text,text,text);
create or replace function public.submit_partner_application(
  p_slug text, p_full_name text, p_phone text, p_telegram text, p_gender text, p_age_range text,
  p_promo_code text default null, p_ip_hash text default null, p_user_agent text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_partner public.partners;
  v_phone   text := public.normalize_uz_phone(p_phone);
  -- Asosiy formadagidek: Telegram username yoki Telegram ochiq telefon raqam
  v_tg      text := coalesce(public.normalize_telegram(p_telegram), public.normalize_uz_phone(p_telegram));
  v_promo   text := public.normalize_promo(p_promo_code);
  v_id      uuid;
begin
  select * into v_partner from public.partners where slug = lower(trim(p_slug)) and is_active;
  if not found then return jsonb_build_object('ok', false, 'error', 'partner'); end if;

  if length(trim(coalesce(p_full_name, ''))) < 3 then
    return jsonb_build_object('ok', false, 'error', 'full_name');
  end if;
  if v_phone is null then return jsonb_build_object('ok', false, 'error', 'phone'); end if;
  if v_tg is null then return jsonb_build_object('ok', false, 'error', 'telegram'); end if;
  if p_gender not in ('ayol','erkak') then return jsonb_build_object('ok', false, 'error', 'gender'); end if;
  if p_age_range not in ('14_18','19_24','25_29','35_plus') then
    return jsonb_build_object('ok', false, 'error', 'age_range');
  end if;

  if exists (select 1 from public.partner_applications
             where phone = v_phone and created_at > now() - interval '10 minutes') then
    return jsonb_build_object('ok', false, 'error', 'duplicate');
  end if;

  if v_promo is not null then
    update public.promocodes set usage_count = usage_count + 1
    where code = v_promo and is_active;
    if not found then v_promo := null; end if;
  end if;

  insert into public.partner_applications
    (partner_id, partner_name, partner_slug, full_name, phone, telegram, gender, age_range, promo_code, ip_hash, user_agent)
  values (v_partner.id, v_partner.full_name, v_partner.slug, trim(p_full_name), v_phone, v_tg,
          p_gender::public.gender, p_age_range::public.age_range, v_promo, p_ip_hash, left(p_user_agent, 400))
  returning id into v_id;

  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- Hamkor arizasini nomzod qoralamasiga aylantirish
create or replace function public.convert_partner_application_to_candidate(p_application_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  app    public.partner_applications;
  root   text;
  v_slug text;
  n      integer := 1;
  v_id   uuid;
begin
  if not public.can_write() then return jsonb_build_object('ok', false, 'error', 'Ruxsat yoʻq.'); end if;

  select * into app from public.partner_applications where id = p_application_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'Ariza topilmadi.'); end if;

  if app.converted_candidate_id is not null then
    return jsonb_build_object('ok', true, 'already', true, 'candidate_id', app.converted_candidate_id);
  end if;

  root := coalesce(nullif(public.slugify(app.full_name), ''), 'nomzod');
  v_slug := root;
  while exists (select 1 from public.candidates where slug = v_slug) loop
    n := n + 1;
    v_slug := root || '-' || n;
  end loop;

  insert into public.candidates (full_name, slug, gender, status, created_by)
  values (app.full_name, v_slug, app.gender, 'draft', auth.uid())
  returning id into v_id;

  insert into public.candidate_social_links (candidate_id, platform, url)
  values (v_id, 'telegram', 'https://t.me/' || ltrim(app.telegram, '@'));

  update public.partner_applications
  set status = 'nomzodga_aylantirildi', converted_candidate_id = v_id
  where id = app.id;

  return jsonb_build_object('ok', true, 'already', false, 'candidate_id', v_id);
end $$;

revoke execute on function public.convert_partner_application_to_candidate(uuid) from anon;
grant execute on function public.get_partner_public(text) to anon, authenticated, service_role;
grant execute on function public.submit_partner_application(text,text,text,text,text,text,text,text,text)
  to anon, authenticated, service_role;
