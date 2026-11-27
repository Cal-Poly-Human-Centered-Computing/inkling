-- Studies and tasks, linked to participants and telemetry.
--
-- What this does:
--   * creates `studies` and `tasks` (rich-text description with inline images, starting code, dataset)
--   * links participants to a study; task order is now tasks.position (participants.task_order is dropped)
--   * task ids in events/snapshots/llm_calls become uuids with foreign keys to tasks
--   * replaces assign_participant(user) with assign_participant(user, study)
--
-- Wrapped in a transaction so a failure leaves nothing half-applied.

begin;

-- ---------------------------------------------------------------------------
-- 0. Safety guard
-- ---------------------------------------------------------------------------
-- participants.study_id is NOT NULL and task ids change type, so existing rows would
-- break. Before real data collection there should only be test data; clear it first:
--     delete from public.participants;   -- cascades to events, snapshots, llm_calls, responses, progress

do $$
begin
  if exists (select 1 from public.participants) then
    raise exception 'participants is not empty. Clear test data first with: delete from public.participants;';
end if;
end
$$;

-- ---------------------------------------------------------------------------
-- 1. Studies
-- ---------------------------------------------------------------------------

create table public.studies (
                                id              uuid primary key default gen_random_uuid(),
                                name            text not null,
                                description     text,
                                enrollment_open boolean not null default false,   -- new studies start closed; open it when ready
                                created_at      timestamptz not null default now(),
                                updated_at      timestamptz not null default now()
);

comment on column public.studies.enrollment_open is
  'When false, assign_participant refuses NEW participants. Already-enrolled participants can still continue.';


-- Add an access_code column
begin;

alter table public.studies add column if not exists access_code text;
alter table public.studies drop constraint if exists studies_access_code_format;

-- Replace any existing code that is not exactly 8 valid characters.
update public.studies
set access_code = substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)
where access_code is not null
  and access_code !~ '^[A-Za-z0-9_-]{8}$';

alter table public.studies
    add constraint studies_access_code_format
        check (access_code is null or access_code ~ '^[A-Za-z0-9_-]{8}$');

comment on column public.studies.access_code is
  'Exactly 8 characters (letters, digits, - or _); null = no code required. Checked by the server for NEW participants only (never sent to the browser; browser roles have no access to this table). Generate one with: update studies set access_code = substr(replace(gen_random_uuid()::text, ''-'', ''''), 1, 8) where id = ''<study id>'';';

commit;

-- ---------------------------------------------------------------------------
-- 2. Tasks
-- ---------------------------------------------------------------------------

create table public.tasks (
                              id            uuid primary key default gen_random_uuid(),
                              study_id      uuid not null references public.studies (id) on delete cascade,
                              position      int  not null,                     -- order within the study; the same for every participant
                              title         text not null,
                              description   jsonb,                             -- rich-text instructions (editor JSON); images inline as data: URIs
                              starting_code text,                              -- plain text on purpose: may be incomplete or invalid JSON/code
                              restricted    boolean not null default false,    -- true: only the code editor + the participant's group modality
                              dataset_url   text,                              -- link to a dataset ...
                              dataset_text  text,                              -- ... or the raw dataset text itself, CSV or JSON (use one or the other)
                              dataset_name  text,                              -- file name WITH extension (.csv/.json); the app uses it to detect the format
                              created_at    timestamptz not null default now(),
                              updated_at    timestamptz not null default now(),

    -- Deferred so positions can be swapped inside one statement/transaction.
                              constraint tasks_position_unique unique (study_id, position) deferrable initially deferred,
                              constraint tasks_description_size check (description is null or octet_length(description::text) <= 5242880),
                              constraint tasks_dataset_one_source check (dataset_url is null or dataset_text is null),
                              constraint tasks_dataset_text_size check (dataset_text is null or octet_length(dataset_text) <= 5242880),
                              constraint tasks_dataset_url_scheme check (dataset_url is null or dataset_url ~* '^https?://')
    );

comment on column public.tasks.description is
  'Rich text stored as the editor''s JSON document. Images are embedded inline as data: URIs (base64) in image nodes; no Storage bucket is used. Capped at 5 MB.';
comment on column public.tasks.restricted is
  'false: participant may use every modality. true: code editor plus only the modality of their study_group.';
comment on column public.tasks.dataset_text is
  'Raw dataset text (CSV or JSON), exactly as uploaded. Parse it in the app, e.g. loadDatasetFromFile(new File([text], dataset_name)). Capped at 5 MB; use dataset_url for anything larger.';

-- ---------------------------------------------------------------------------
-- 3. Keep updated_at current
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
return new;
end;
$$;

create trigger studies_set_updated_at before update on public.studies
    for each row execute function public.set_updated_at();
create trigger tasks_set_updated_at before update on public.tasks
    for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 4. Link participants to a study
-- ---------------------------------------------------------------------------
-- on delete restrict: a study that has participants cannot be deleted by accident.
-- user_id stays unique, so a login belongs to one study. To allow one login in several
-- studies later, change that to unique (user_id, study_id) and update the lookups.

alter table public.participants
    add column study_id uuid not null references public.studies (id) on delete restrict,
drop column task_order;                          -- order now comes from tasks.position

alter table public.participants
    add constraint participants_study_seq_unique unique (study_id, seq_number);

ALTER TABLE public.participants
    DROP CONSTRAINT participants_user_id_key;

-- ---------------------------------------------------------------------------
-- 5. Task ids in telemetry become uuids that point at tasks
-- ---------------------------------------------------------------------------
-- No on-delete action: a task (or study) that has telemetry cannot be deleted, which
-- protects collected data. progress.step stays free text; use 'task:<task uuid>'.

alter table public.events    alter column task_id type uuid using task_id::uuid;
alter table public.snapshots alter column task_id type uuid using task_id::uuid;
alter table public.llm_calls alter column task_id type uuid using task_id::uuid;

alter table public.events    add constraint events_task_id_fkey    foreign key (task_id) references public.tasks (id);
alter table public.snapshots add constraint snapshots_task_id_fkey foreign key (task_id) references public.tasks (id);
alter table public.llm_calls add constraint llm_calls_task_id_fkey foreign key (task_id) references public.tasks (id);

-- ---------------------------------------------------------------------------
-- 6. Group assignment, now per study
-- ---------------------------------------------------------------------------
-- Call from the SERVER with the secret/service-role key. Idempotent for the same user.
-- Raises: 'study_not_found', 'enrollment_closed' (new participants only)
-- Balancing, ties and enrollment numbers are all computed within the study.

drop function if exists public.assign_participant(uuid);

create or replace function public.assign_participant(p_user_id uuid, p_study_id uuid)
returns public.participants
language plpgsql
security definer
set search_path = public
as $$
declare
existing   public.participants;
  the_study  public.studies;
  n_sketch   int;
  n_nl       int;
  last_group text;
  grp        text;
  seq_no     int;
  result     public.participants;
begin
  -- Serialize concurrent assignments for this study so counts cannot race.
  perform pg_advisory_xact_lock(hashtext('assign_participant:' || p_study_id::text));

    select * into the_study from public.studies where id = p_study_id;
    if not found then
        raise exception 'study_not_found';
    end if;
      if not the_study.enrollment_open then
        raise exception 'enrollment_closed';
    end if;

    select count(*) filter (where study_group = 'sketch'),
        count(*) filter (where study_group = 'nl')
    into n_sketch, n_nl
    from public.participants
    where study_id = p_study_id
      and status in ('in_progress', 'completed');

    select study_group into last_group
    from public.participants
    where study_id = p_study_id
    order by seq_number desc
        limit 1;

    if n_sketch < n_nl then
        grp := 'sketch';
      elsif n_nl < n_sketch then
        grp := 'nl';
      elsif last_group = 'sketch' then
        grp := 'nl';
    else
        grp := 'sketch';
    end if;

    select coalesce(max(seq_number), 0) + 1 into seq_no
    from public.participants where study_id = p_study_id;

    insert into public.participants (user_id, study_id, study_group, seq_number)
    values (p_user_id, p_study_id, grp, seq_no)
        returning * into result;

    return result;
end;
$$;

revoke all on function public.assign_participant(uuid, uuid) from public, anon, authenticated;
grant execute on function public.assign_participant(uuid, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 7. Admin view, now per study
-- ---------------------------------------------------------------------------

drop view if exists public.group_counts;
create view public.group_counts with (security_invoker = true) as
select study_id,
       study_group,
       count(*) filter (where status = 'in_progress') as in_progress,
    count(*) filter (where status = 'completed')   as completed,
    count(*) filter (where status in ('abandoned', 'withdrawn')) as dropped
from public.participants
group by study_id, study_group;

-- ---------------------------------------------------------------------------
-- 8. Privileges and Row Level Security
-- ---------------------------------------------------------------------------
-- Supabase no longer grants new tables automatically. Only the server (service_role)
-- gets access; anon/authenticated get none, so the browser cannot touch these tables.

grant select, insert, update, delete on public.studies, public.tasks to service_role;
grant select on public.group_counts to service_role;

alter table public.studies enable row level security;
alter table public.tasks   enable row level security;
-- No policies: with RLS on and no grants to browser roles, only the server can access them.

commit;