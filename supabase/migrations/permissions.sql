grant usage on schema public to service_role;

grant select, insert, update, delete
      on public.participants, public.progress, public.events,
          public.snapshots, public.llm_calls, public.responses
          to service_role;

grant select on public.group_counts to service_role;

grant usage, select on all sequences in schema public to service_role;

grant execute on function public.assign_participant(uuid) to service_role;