-- Study schema: participants, progress, telemetry events, snapshots, LLM call logs, questionnaire responses.
-- Designed for Supabase (Postgres). Run via the SQL editor or `supabase db push`.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.participants (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null unique references auth.users (id) on delete cascade,
  study_group  text not null check (study_group in ('sketch', 'nl')),
  task_order   text[] not null
               default array['convergent-1','convergent-2','divergent-1','divergent-2'],  -- same for everyone; stored for the record
  seq_number   int  not null,                   -- 1,2,3... order of enrollment (overall)
  status       text not null default 'in_progress'
               check (status in ('in_progress', 'completed', 'abandoned', 'withdrawn')),
  consented_at timestamptz,
  created_at   timestamptz not null default now(),
  completed_at timestamptz
);

comment on column public.participants.study_group is
  'sketch = code + sketching only; nl = code + natural language only';
comment on column public.participants.status is
  'abandoned/withdrawn participants are ignored by group balancing';

create table public.progress (
  participant_id uuid not null references public.participants (id) on delete cascade,
  step           text not null,                 -- e.g. consent, instructions, task:convergent-1, survey, done
  started_at     timestamptz not null default now(),
  completed_at   timestamptz,
  primary key (participant_id, step)
);

-- One row per interaction. (participant_id, task_id, seq) is unique so that
-- client retries after a failed flush cannot create duplicates.
create table public.events (
  id             bigint generated always as identity primary key,
  participant_id uuid not null references public.participants (id) on delete cascade,
  task_id        text not null,
  seq            int  not null,
  client_ts      timestamptz,                   -- when the client says it happened
  server_ts      timestamptz not null default now(),
  event_type     text not null,
  payload        jsonb,
  unique (participant_id, task_id, seq)
);

-- Full interface state checkpoints (task start/end, and every N events).
create table public.snapshots (
  id             bigint generated always as identity primary key,
  participant_id uuid not null references public.participants (id) on delete cascade,
  task_id        text not null,
  seq            int  not null,                 -- event seq this snapshot was taken at
  reason         text not null default 'checkpoint',  -- start | end | checkpoint
  client_ts      timestamptz,
  server_ts      timestamptz not null default now(),
  state          jsonb not null,
  unique (participant_id, task_id, seq, reason)
);

-- Every call made to the Anthropic API on a participant's behalf.
create table public.llm_calls
(
    id               bigint generated always as identity primary key,
    participant_id   uuid        not null references public.participants (id) on delete cascade,
    task_id          text,
    created_at       timestamptz not null default now(),
    model            text,
    request          jsonb, -- prompt / annotation text (image bytes go in Storage, not here)
    response         jsonb,
    image_path       text,  -- path inside the private canvas-images bucket
    image_sha256     text,  -- hash of the exact bytes sent to the model
    image_media_type text,  -- e.g. image/png
    latency_ms       int,
    input_tokens     int,
    output_tokens    int,
    error            text
);


-- Questionnaire / consent / free-text answers, one row per instrument.
create table public.responses (
  id             bigint generated always as identity primary key,
  participant_id uuid not null references public.participants (id) on delete cascade,
  instrument_id  text not null,                 -- e.g. demographics, post-task-1, sus, final-comments
  answers        jsonb not null,
  submitted_at   timestamptz not null default now(),
  unique (participant_id, instrument_id)
);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------

create index llm_calls_participant_idx       on public.llm_calls (participant_id, created_at);

-- ---------------------------------------------------------------------------
-- Atomic group + task-order assignment
-- ---------------------------------------------------------------------------
-- Call from your SvelteKit SERVER with the service-role key, passing the
-- verified user id from the session. Idempotent: calling it again for the same
-- user returns the existing row.
--
-- Group rule: assign to whichever group has fewer non-abandoned participants;
-- ties go to the group that did NOT get the previous participant, so with no
-- abandonment this is strict alternation (sketch, nl, sketch, nl, ...).
--
-- Task order is the same for everyone (the participants.task_order default), so
-- this function only assigns the group.

create or replace function public.assign_participant(p_user_id uuid)
returns public.participants
language plpgsql
security definer
set search_path = public
as $$
declare
  existing   public.participants;
  n_sketch   int;
  n_nl       int;
  last_group text;
  grp        text;
  seq_no     int;
  result     public.participants;
begin
  -- Serialize concurrent assignments so counts cannot race.
  perform pg_advisory_xact_lock(hashtext('assign_participant'));

  select * into existing from public.participants where user_id = p_user_id;
  if found then
    return existing;
  end if;

  select count(*) filter (where study_group = 'sketch'),
         count(*) filter (where study_group = 'nl')
    into n_sketch, n_nl
    from public.participants
   where status in ('in_progress', 'completed');

  select study_group into last_group
    from public.participants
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

  select coalesce(max(seq_number), 0) + 1 into seq_no from public.participants;

  insert into public.participants (user_id, study_group, seq_number)
  values (p_user_id, grp, seq_no)
  returning * into result;

  return result;
end;
$$;

revoke all on function public.assign_participant(uuid) from public, anon, authenticated;
grant execute on function public.assign_participant(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
-- The service-role key bypasses RLS, so your server can read and write
-- everything. The policies below only govern direct browser access with the
-- anon/authenticated key: participants see their own rows and may append their
-- own events/snapshots, nothing else.

alter table public.participants enable row level security;
alter table public.progress     enable row level security;
alter table public.events       enable row level security;
alter table public.snapshots    enable row level security;
alter table public.llm_calls    enable row level security;
alter table public.responses    enable row level security;

create policy "own participant row: read"
  on public.participants for select to authenticated
  using (user_id = auth.uid());

create policy "own progress: read"
  on public.progress for select to authenticated
  using (participant_id in (select id from public.participants where user_id = auth.uid()));

create policy "own events: insert"
  on public.events for insert to authenticated
  with check (participant_id in (select id from public.participants where user_id = auth.uid()));

create policy "own snapshots: insert"
  on public.snapshots for insert to authenticated
  with check (participant_id in (select id from public.participants where user_id = auth.uid()));

-- llm_calls and responses: no browser policies, so only the server (service role) can touch them.
-- progress writes also go through the server so participants cannot skip steps.

-- ---------------------------------------------------------------------------
-- Admin helper view (server/service-role only; no policies means no browser access)
-- ---------------------------------------------------------------------------

create view public.group_counts with (security_invoker = true) as
select study_group,
       count(*) filter (where status = 'in_progress') as in_progress,
       count(*) filter (where status = 'completed')   as completed,
       count(*) filter (where status in ('abandoned', 'withdrawn')) as dropped
  from public.participants
 group by study_group;
