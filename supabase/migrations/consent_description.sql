begin;

alter table public.studies
  add column if not exists consent_description jsonb;

comment on column public.studies.consent_description is
  'Optional TipTap JSON document shown as the study consent form description.';

commit;
