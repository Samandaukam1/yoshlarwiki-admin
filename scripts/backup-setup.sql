begin;
create or replace function public.yw_export_backup_20261205() returns jsonb
language plpgsql stable security invoker set search_path=public,pg_catalog as $$
declare result jsonb='{}'::jsonb; source_table record; rows jsonb;
begin
 for source_table in select tablename from pg_tables where schemaname='public' order by tablename loop
  execute format('select coalesce(jsonb_agg(to_jsonb(r)),''[]''::jsonb) from public.%I r',source_table.tablename) into rows;
  result=jsonb_set(result,array[source_table.tablename],rows);
 end loop;
 return jsonb_build_object('captured_at',now(),'tables',result,
 'functions',(select coalesce(jsonb_agg(jsonb_build_object('name',p.oid::regprocedure::text,'definition',pg_get_functiondef(p.oid))),'[]') from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prokind='f' and p.proname<>'yw_export_backup_20261205'),
 'policies',(select coalesce(jsonb_agg(to_jsonb(p)),'[]') from pg_policies p where schemaname='public'),
 'indexes',(select coalesce(jsonb_agg(to_jsonb(i)),'[]') from pg_indexes i where schemaname='public'),
 'columns',(select coalesce(jsonb_agg(to_jsonb(c)),'[]') from information_schema.columns c where table_schema='public'),
 'enums',(select coalesce(jsonb_agg(jsonb_build_object('type',t.typname,'value',e.enumlabel,'order',e.enumsortorder)),'[]') from pg_type t join pg_enum e on e.enumtypid=t.oid join pg_namespace n on n.oid=t.typnamespace where n.nspname='public'),
 'triggers',(select coalesce(jsonb_agg(jsonb_build_object('table',c.relname,'definition',pg_get_triggerdef(t.oid))),'[]') from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and not t.tgisinternal),
 'storage_objects',(select coalesce(jsonb_agg(to_jsonb(o)),'[]') from storage.objects o));
end $$;
revoke all on function public.yw_export_backup_20261205() from public,anon,authenticated;
grant execute on function public.yw_export_backup_20261205() to service_role;
notify pgrst,'reload schema';
commit;
