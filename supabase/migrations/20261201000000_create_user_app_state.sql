create table if not exists public.user_app_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object'),
  updated_at timestamptz not null default now()
);

alter table public.user_app_state enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'user_app_state' and policyname = 'Users can read their own app state') then
    create policy "Users can read their own app state"
      on public.user_app_state
      for select
      to authenticated
      using ((select auth.uid()) = user_id);
  end if;

  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'user_app_state' and policyname = 'Users can insert their own app state') then
    create policy "Users can insert their own app state"
      on public.user_app_state
      for insert
      to authenticated
      with check ((select auth.uid()) = user_id);
  end if;

  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'user_app_state' and policyname = 'Users can update their own app state') then
    create policy "Users can update their own app state"
      on public.user_app_state
      for update
      to authenticated
      using ((select auth.uid()) = user_id)
      with check ((select auth.uid()) = user_id);
  end if;

  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'user_app_state' and policyname = 'Users can delete their own app state') then
    create policy "Users can delete their own app state"
      on public.user_app_state
      for delete
      to authenticated
      using ((select auth.uid()) = user_id);
  end if;
end
$$;

revoke all on public.user_app_state from anon;
grant select, insert, update, delete on public.user_app_state to authenticated;
