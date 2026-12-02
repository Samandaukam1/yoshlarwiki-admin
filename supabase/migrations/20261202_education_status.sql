-- Explicit education status; legacy entries without evidence remain unknown.
alter table public.candidate_education add column if not exists study_status text check (study_status in ('studying','graduated'));
update public.candidate_education set study_status = case when is_current then 'studying' when end_year is not null then 'graduated' end where study_status is null and (is_current or end_year is not null);
