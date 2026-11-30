begin;
set local lock_timeout='5s';
set local statement_timeout='20s';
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
  for each row execute function public.set_updated_at();
drop trigger if exists partner_applications_touch on public.partner_applications;
create trigger partner_applications_touch before update on public.partner_applications
  for each row execute function public.set_updated_at();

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
  if p_gender is null or p_gender not in ('ayol','erkak') then return jsonb_build_object('ok', false, 'error', 'gender'); end if;
  if p_age_range is null or p_age_range not in ('14_18','19_24','25_29','35_plus') then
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

revoke execute on function public.convert_partner_application_to_candidate(uuid) from public, anon;
grant execute on function public.convert_partner_application_to_candidate(uuid) to authenticated, service_role;
grant execute on function public.get_partner_public(text) to anon, authenticated, service_role;
grant execute on function public.submit_partner_application(text,text,text,text,text,text,text,text,text)
  to anon, authenticated, service_role;

notify pgrst, 'reload schema';
commit;
