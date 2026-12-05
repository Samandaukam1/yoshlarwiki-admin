-- Apply ONLY after a verified full backup. Additive and transactional.
begin;
alter table public.candidate_accounts add column if not exists frozen_at timestamptz;
alter table public.candidate_accounts add column if not exists membership_started_at timestamptz not null default now();
alter table public.candidate_accounts add column if not exists archived_by_membership boolean not null default false;
alter table public.candidate_accounts add column if not exists phone text;
alter table public.candidates add column if not exists vip_started_at timestamptz;
alter table public.candidates add column if not exists last_self_edit_at timestamptz;

-- Preserve the actual original start date; never revive an already frozen/expired account.
do $$ begin
 if not exists(select 1 from site_settings where key='release25_membership_year') then
  update candidate_accounts set membership_started_at=created_at,
   expires_at=case when expires_at>now() then greatest(expires_at,created_at+interval '1 year') else expires_at end;
  insert into site_settings(key,value,is_public) values('release25_membership_year','true'::jsonb,false);
 end if;
end $$;

create table if not exists public.articles (
 id bigint generated always as identity primary key,
 author_id uuid not null references public.candidates(id) on delete restrict,
 author_name text not null default '', author_portrait_url text, author_slug text,
 title text not null check(length(title) between 3 and 250),
 summary text not null default '' check(length(summary)<=1500),
 body text not null check(length(body) between 20 and 100000),
 image_url text,
 status text not null default 'pending' check(status in ('pending','published','rejected','archived')),
 rejection_reason text,
 view_count bigint not null default 0,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), published_at timestamptz
);
create index if not exists articles_author_status on public.articles(author_id,status);
create index if not exists articles_published on public.articles(published_at desc) where status='published';
create table if not exists public.member_likes (
 id bigint generated always as identity primary key,
 member_id uuid not null references public.candidates(id) on delete cascade,
 profile_id uuid references public.candidates(id) on delete cascade,
 article_id bigint references public.articles(id) on delete cascade,
 created_at timestamptz not null default now(),
 check(num_nonnulls(profile_id,article_id)=1),check(profile_id is null or member_id<>profile_id),
 unique(member_id,profile_id),unique(member_id,article_id)
);
create table if not exists public.member_notifications (
 id bigint generated always as identity primary key,
 member_id uuid not null references public.candidates(id) on delete cascade,
 kind text not null, title text not null, href text, dedupe_key text unique,
 created_at timestamptz not null default now(), read_at timestamptz
);
create index if not exists notifications_inbox on public.member_notifications(member_id,created_at desc);
create table if not exists public.profile_revisions (
 id bigint generated always as identity primary key,
 candidate_id uuid not null references public.candidates(id) on delete cascade,
 snapshot jsonb not null, reason text not null, created_at timestamptz not null default now()
);
create table if not exists public.content_views (
 article_id bigint not null references public.articles(id) on delete cascade,
 visitor_hash text not null, viewed_on date not null default current_date,
 primary key(article_id,visitor_hash,viewed_on)
);

-- New private tables expose no member data to anon/authenticated. API derives member identity from session.
do $$ declare t text; begin
 foreach t in array array['articles','member_likes','member_notifications','profile_revisions','content_views'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from anon,authenticated',t);
  execute format('grant all on public.%I to service_role',t);
 end loop;
end $$;
grant usage,select on all sequences in schema public to service_role;
grant select on public.articles to anon,authenticated;
drop policy if exists articles_public on public.articles;
create policy articles_public on public.articles for select to anon,authenticated using(status='published');
drop policy if exists articles_admin on public.articles;
create policy articles_admin on public.articles for all to authenticated using(public.can_write()) with check(public.can_write());
grant insert,update,delete on public.articles to authenticated;

-- Lifecycle is idempotent. Only profiles archived by membership are automatically republished.
create or replace function public.membership_maintenance() returns void language plpgsql security definer set search_path=public as $$
begin
 insert into member_notifications(member_id,kind,title,href,dedupe_key)
 select candidate_id,'membership_ending','Aʼzolik muddatingiz tugashiga 7 kundan kam qoldi.','/kabinet?bolim=membership','membership-warning:'||id||':'||expires_at
 from candidate_accounts where expires_at>now() and expires_at<=now()+interval '7 days' and frozen_at is null on conflict(dedupe_key) do nothing;
 insert into member_notifications(member_id,kind,title,href,dedupe_key)
 select id,'vip_ending','VIP muddatingiz tugashiga 7 kundan kam qoldi.','/kabinet?bolim=vip','vip-warning:'||id||':'||vip_until
 from candidates where is_vip and vip_until>now() and vip_until<=now()+interval '7 days' on conflict(dedupe_key) do nothing;
 insert into member_notifications(member_id,kind,title,href,dedupe_key)
 select a.candidate_id,'membership_expired','Aʼzolik muddati tugadi. Hisobingiz muzlatildi.','/kabinet?bolim=membership','membership-expired:'||a.id||':'||a.expires_at
 from candidate_accounts a where a.expires_at<=now() on conflict(dedupe_key) do nothing;
 update candidate_accounts a set archived_by_membership=true where (a.expires_at<=now() or a.frozen_at is not null) and exists(select 1 from candidates c where c.id=a.candidate_id and c.status='published');
 update candidates c set status='archived',is_vip=false,vip_theme='default' where c.status='published' and exists(select 1 from candidate_accounts a where a.candidate_id=c.id and (a.expires_at<=now() or a.frozen_at is not null));
 insert into member_notifications(member_id,kind,title,href,dedupe_key)
 select id,'vip_expired','VIP muddati tugadi.','/kabinet?bolim=vip','vip-expired:'||id||':'||vip_until from candidates where is_vip and vip_until<=now() on conflict(dedupe_key) do nothing;
 update candidates set is_vip=false,vip_theme='default' where is_vip and (vip_until is null or vip_until<=now());
 update candidates c set status='published' where c.status='archived' and exists(select 1 from candidate_accounts a where a.candidate_id=c.id and a.archived_by_membership and a.frozen_at is null and a.expires_at>now());
 update candidate_accounts set archived_by_membership=false where archived_by_membership and frozen_at is null and expires_at>now();
end $$;
revoke all on function public.membership_maintenance() from public,anon,authenticated;
grant execute on function public.membership_maintenance() to service_role;

create or replace function public.member_toggle_like(p_member uuid,p_profile uuid default null,p_article bigint default null) returns jsonb language plpgsql security definer set search_path=public as $$
declare found_id bigint; target_owner uuid; n bigint; liked boolean;
begin
 if num_nonnulls(p_profile,p_article)<>1 then raise exception 'Notoʻgʻri obyekt'; end if;
 if not exists(select 1 from candidate_accounts where candidate_id=p_member and frozen_at is null and expires_at>now()) then raise exception 'Hisob faol emas'; end if;
 if p_profile is not null then
  if p_profile=p_member then raise exception 'Oʻz profilingizga Like qoʻya olmaysiz'; end if;
  select id into target_owner from candidates where id=p_profile and status='published';
 else select author_id into target_owner from articles where id=p_article and status='published'; end if;
 if target_owner is null then raise exception 'Nashr topilmadi'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_member::text||coalesce(p_profile::text,p_article::text),0));
 select id into found_id from member_likes where member_id=p_member and profile_id is not distinct from p_profile and article_id is not distinct from p_article;
 if found_id is null then
  insert into member_likes(member_id,profile_id,article_id) values(p_member,p_profile,p_article); liked=true;
  if target_owner<>p_member then insert into member_notifications(member_id,kind,title,href) values(target_owner,'like','Yangi Like qoʻyildi.',case when p_article is not null then '/maqola/'||p_article else '/yoshlar/'||(select slug from candidates where id=p_profile) end); end if;
 else delete from member_likes where id=found_id; liked=false; end if;
 select count(*) into n from member_likes where profile_id is not distinct from p_profile and article_id is not distinct from p_article;
 return jsonb_build_object('liked',liked,'count',n);
end $$;
revoke all on function public.member_toggle_like(uuid,uuid,bigint) from public,anon,authenticated;
grant execute on function public.member_toggle_like(uuid,uuid,bigint) to service_role;

create or replace function public.article_view(p_article bigint,p_visitor text) returns void language plpgsql security definer set search_path=public as $$
begin
 if length(p_visitor)<>64 or not exists(select 1 from articles where id=p_article and status='published') then return; end if;
 insert into content_views(article_id,visitor_hash) values(p_article,p_visitor) on conflict do nothing;
 if found then update articles set view_count=view_count+1 where id=p_article; end if;
end $$;
revoke all on function public.article_view(bigint,text) from public,anon,authenticated;
grant execute on function public.article_view(bigint,text) to service_role;

-- Atomic cooldown claim is rolled back by the caller on failed save; timestamp is not client writable.
create or replace function public.member_claim_edit(p_member uuid) returns timestamptz language plpgsql security definer set search_path=public as $$
declare claimed timestamptz;
begin
 update candidates c set last_self_edit_at=now() where id=p_member and is_vip and vip_until>now()
 and (last_self_edit_at is null or last_self_edit_at<=now()-interval '30 days')
 and exists(select 1 from candidate_accounts a where a.candidate_id=c.id and a.expires_at>now() and a.frozen_at is null)
 returning last_self_edit_at into claimed;
 if claimed is null then raise exception 'Profilni tahrirlash uchun faol VIP va 30 kunlik muddat talab qilinadi'; end if;
 return claimed;
end $$;
revoke all on function public.member_claim_edit(uuid) from public,anon,authenticated;
grant execute on function public.member_claim_edit(uuid) to service_role;

-- Keep existing encrypted values for compatibility until all account screens use one-time passwords.
-- No accounts, IDs, certificates, files or published content are deleted by this migration.
create or replace function public.member_save_profile(p_member uuid,p jsonb) returns void language plpgsql security definer set search_path=public as $$
declare c public.candidates; snap jsonb;
begin
 select * into c from candidates where id=p_member for update;
 if c.id is null then raise exception 'Profil topilmadi'; end if;
 if not c.is_vip or c.vip_until is null or c.vip_until<=now() then raise exception 'Faqat faol VIP aʼzo tahrirlay oladi'; end if;
 if c.last_self_edit_at>now()-interval '30 days' then raise exception 'Har 30 kunda bir marta tahrirlash mumkin'; end if;
 if not exists(select 1 from candidate_accounts where candidate_id=p_member and expires_at>now() and frozen_at is null) then raise exception 'Hisob muzlatilgan'; end if;
 snap=jsonb_build_object('candidate',to_jsonb(c),'education',(select coalesce(jsonb_agg(to_jsonb(e)),'[]') from candidate_education e where candidate_id=p_member),'experience',(select coalesce(jsonb_agg(to_jsonb(e)),'[]') from candidate_experience e where candidate_id=p_member),'achievements',(select coalesce(jsonb_agg(to_jsonb(e)),'[]') from candidate_achievements e where candidate_id=p_member),'projects',(select coalesce(jsonb_agg(to_jsonb(e)),'[]') from candidate_projects e where candidate_id=p_member),'socials',(select coalesce(jsonb_agg(to_jsonb(e)),'[]') from candidate_social_links e where candidate_id=p_member));
 insert into profile_revisions(candidate_id,snapshot,reason) values(p_member,snap,'self-edit');
 update candidates set full_name=p->>'full_name',title=nullif(p->>'title',''),intro=nullif(p->>'intro',''),about=nullif(p->>'about',''),birth_date=nullif(p->>'birth_date','')::date,birth_place=nullif(p->>'birth_place',''),activity_field=nullif(p->>'activity_field',''),direction=nullif(p->>'direction',''),specialization=nullif(p->>'specialization',''),video_url=nullif(p->>'video_url',''),years_experience=nullif(p->>'years_experience','')::integer,last_self_edit_at=now(),portrait_url=coalesce(nullif(p->>'portrait_url',''),portrait_url),og_image_url=case when p?'portrait_url' and (og_image_url is null or og_image_url=portrait_url) then p->>'portrait_url' else og_image_url end where id=p_member;
 if p?'portrait_url' then update anketalar set photo_url=p->>'portrait_url',photo_path=p->>'photo_path',photo_white_url=p->>'photo_white_url' where candidate_id=p_member;end if;
 delete from candidate_education where candidate_id=p_member;
 insert into candidate_education(candidate_id,institution,degree,start_year,end_year,study_status,is_current,sort_order)
 select p_member,x->>'institution',nullif(x->>'degree',''),nullif(x->>'start_year','')::integer,nullif(x->>'end_year','')::integer,
 coalesce(nullif(x->>'study_status',''),(select value->>'study_status' from jsonb_array_elements(snap->'education') where value->>'institution'=x->>'institution' limit 1)),
 coalesce(coalesce(x->>'study_status',(select value->>'study_status' from jsonb_array_elements(snap->'education') where value->>'institution'=x->>'institution' limit 1))='studying',false),ord::integer
 from jsonb_array_elements(coalesce(p->'education','[]')) with ordinality as j(x,ord);
 delete from candidate_experience where candidate_id=p_member;
 insert into candidate_experience(candidate_id,year_label,title,subtitle,sort_order) select p_member,coalesce(nullif(x->>'year_label',''),'—'),x->>'title',nullif(x->>'description',''),ord::integer from jsonb_array_elements(coalesce(p->'experience','[]')) with ordinality as j(x,ord);
 delete from candidate_achievements where candidate_id=p_member;
 insert into candidate_achievements(candidate_id,title,year,sort_order) select p_member,x->>'title',nullif(x->>'year','')::integer,ord::integer from jsonb_array_elements(coalesce(p->'achievements','[]')) with ordinality as j(x,ord);
 delete from candidate_projects where candidate_id=p_member;
 insert into candidate_projects(candidate_id,title,url,description,sort_order) select p_member,x->>'title',nullif(x->>'url',''),nullif(x->>'description',''),ord::integer from jsonb_array_elements(coalesce(p->'projects','[]')) with ordinality as j(x,ord);
 delete from candidate_social_links where candidate_id=p_member;
 insert into candidate_social_links(candidate_id,platform,url,sort_order) select p_member,x->>'platform',x->>'url',ord::integer from jsonb_array_elements(coalesce(p->'socials','[]')) with ordinality as j(x,ord);
end $$;
revoke all on function public.member_save_profile(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.member_save_profile(uuid,jsonb) to service_role;

create or replace function public.admin_correct_profile(p_member uuid,p_version timestamptz,p_changes jsonb,p_related jsonb default '[]'::jsonb) returns void language plpgsql security definer set search_path=public as $$
declare c public.candidates; k text; related jsonb; observed jsonb; target_table text; target_field text;
begin
 select * into c from candidates where id=p_member for update;
 if c.id is null or c.updated_at<>p_version then raise exception 'Profil oʻzgargan'; end if;
 for k in select jsonb_object_keys(p_changes) loop
  if not k=any(array['title','intro','about','activity_field','direction','specialization','birth_place']) then raise exception 'Maydon ruxsat etilmagan'; end if;
 end loop;
 insert into profile_revisions(candidate_id,snapshot,reason) values(p_member,jsonb_build_object('candidate',to_jsonb(c),'related',p_related),'admin-text-correction');
 for related in select value from jsonb_array_elements(p_related) loop
  target_table=related->>'table';target_field=related->>'field';
  if not ((target_table='candidate_education' and target_field=any(array['institution','degree'])) or (target_table='candidate_experience' and target_field=any(array['title','subtitle','year_label'])) or (target_table='candidate_achievements' and target_field=any(array['title','description'])) or (target_table='candidate_projects' and target_field=any(array['title','description']))) then raise exception 'Boʻlim maydoni ruxsat etilmagan'; end if;
  execute format('select jsonb_build_object(''value'',coalesce(%I::text,'''')) from public.%I where id=$1 and candidate_id=$2 for update',target_field,target_table) into observed using (related->>'rowId')::uuid,p_member;
  if observed is null or observed->>'value'<>related->>'before' then raise exception 'Boʻlim oʻzgargan';end if;
  execute format('update public.%I set %I=$1 where id=$2 and candidate_id=$3',target_table,target_field) using related->>'after',(related->>'rowId')::uuid,p_member;
 end loop;

 update candidates set title=case when p_changes?'title' then nullif(p_changes->>'title','') else title end,
 intro=case when p_changes?'intro' then nullif(p_changes->>'intro','') else intro end,
 about=case when p_changes?'about' then nullif(p_changes->>'about','') else about end,
 activity_field=case when p_changes?'activity_field' then nullif(p_changes->>'activity_field','') else activity_field end,
 direction=case when p_changes?'direction' then nullif(p_changes->>'direction','') else direction end,
 specialization=case when p_changes?'specialization' then nullif(p_changes->>'specialization','') else specialization end,
 birth_place=case when p_changes?'birth_place' then nullif(p_changes->>'birth_place','') else birth_place end where id=p_member;
end $$;
revoke all on function public.admin_correct_profile(uuid,timestamptz,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.admin_correct_profile(uuid,timestamptz,jsonb,jsonb) to service_role;

create or replace function public.article_like_counts(p_ids bigint[]) returns jsonb language sql stable security definer set search_path=public as $$
 select coalesce(jsonb_object_agg(a.id::text,a.n),'{}') from (
  select articles.id,count(member_likes.id) as n from articles left join member_likes on member_likes.article_id=articles.id
  where articles.id=any(p_ids[1:100]) and articles.status='published' group by articles.id
 ) a
$$;
revoke all on function public.article_like_counts(bigint[]) from public;
grant execute on function public.article_like_counts(bigint[]) to anon,authenticated,service_role;
-- Current membership fee; no invented original price or discount.
insert into public.site_settings(key,value,is_public) values('about',jsonb_build_object('fee_amount','35000','fee_original_amount','','fee_discount_enabled',false,'fee_period','1 yillik aʼzolik uchun'),true)
on conflict(key) do update set value=site_settings.value||excluded.value,is_public=true where not (site_settings.value ? 'fee_original_amount');

create or replace function public.admin_moderate_article(p_id bigint,p_patch jsonb) returns void language plpgsql security definer set search_path=public as $$
declare old public.articles; next_status text;
begin
 select * into old from articles where id=p_id for update;
 if old.id is null then raise exception 'Maqola topilmadi';end if;
 next_status=p_patch->>'status';
 if not next_status=any(array['pending','published','rejected','archived']) then raise exception 'Holat notoʻgʻri';end if;
 if next_status='rejected' and length(trim(coalesce(p_patch->>'rejection_reason','')))=0 then raise exception 'Rad etish sababi kerak';end if;
 update articles set title=p_patch->>'title',summary=coalesce(p_patch->>'summary',''),body=p_patch->>'body',image_url=nullif(p_patch->>'image_url',''),status=next_status,rejection_reason=case when next_status='rejected' then p_patch->>'rejection_reason' else null end,published_at=case when next_status='published' then coalesce(old.published_at,now()) else old.published_at end,updated_at=now() where id=p_id;
 if old.status<>next_status and next_status=any(array['published','rejected']) then
  insert into member_notifications(member_id,kind,title,href) values(old.author_id,'article_'||next_status,case when next_status='published' then 'Maqolangiz nashr etildi: '||(p_patch->>'title') else 'Maqola rad etildi: '||(p_patch->>'rejection_reason') end,case when next_status='published' then '/maqola/'||p_id else '/kabinet?bolim=articles' end);
 end if;
end $$;
revoke all on function public.admin_moderate_article(bigint,jsonb) from public,anon,authenticated;
grant execute on function public.admin_moderate_article(bigint,jsonb) to service_role;

create or replace function public.admin_delete_member_account(p_member uuid) returns void language plpgsql security definer set search_path=public as $$
begin
 insert into site_settings(key,value,is_public) values('deleted_account_'||p_member,'true'::jsonb,false)
 on conflict(key) do update set value='true'::jsonb,is_public=false;
 delete from candidate_accounts where candidate_id=p_member;
 update candidates set is_vip=false,vip_until=null,vip_theme='default' where id=p_member;
end $$;
revoke all on function public.admin_delete_member_account(uuid) from public,anon,authenticated;
grant execute on function public.admin_delete_member_account(uuid) to service_role;

notify pgrst,'reload schema';
commit;
