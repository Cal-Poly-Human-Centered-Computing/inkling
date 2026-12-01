create or replace function public.reorder_study_tasks(p_study_id uuid, p_task_ids uuid[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
task_count integer;
begin
  perform pg_advisory_xact_lock(hashtext('reorder_study_tasks:' || p_study_id::text));

  -- Positions are the task order every participant sees, so they are frozen once anyone has enrolled.
  if exists (select 1 from public.participants where study_id = p_study_id) then
    raise exception 'study_has_participants';
end if;

select count(*) into task_count
from public.tasks
where study_id = p_study_id;

if cardinality(p_task_ids) is distinct from task_count
    or (
      select count(distinct requested.task_id)
      from unnest(p_task_ids) as requested(task_id)
    ) <> task_count
    or exists (
      select 1
      from unnest(p_task_ids) as requested(task_id)
      where not exists (
        select 1 from public.tasks t
        where t.study_id = p_study_id and t.id = requested.task_id
      )
    )
  then
    raise exception 'invalid_task_order';
end if;

set constraints tasks_position_unique deferred;

update public.tasks t
set position = requested.position
    from unnest(p_task_ids) with ordinality as requested(task_id, position)
where t.study_id = p_study_id
  and t.id = requested.task_id
  and t.position is distinct from requested.position;   -- leave unchanged tasks alone
end;
$$;

revoke all on function public.reorder_study_tasks(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.reorder_study_tasks(uuid, uuid[]) to service_role;