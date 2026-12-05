-- Supabase pg_cron, after the core migration and verified backup.
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('yoshlarwiki-membership-expiry','* * * * *','select public.membership_maintenance();');
