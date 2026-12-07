create table if not exists public.user_app_records (
  user_id uuid not null references auth.users (id) on delete cascade,
  collection text not null check (collection in (
    'transactions', 'accounts', 'accountTypes', 'categories', 'budgets',
    'goals', 'recurringPayments', 'credits', 'groups', 'trips',
    'tripExpenses', 'wishlist', 'jobs', 'salaryEvents', 'payslips',
    'tfrEntries', 'assets', 'trades', 'portfolioSnapshots', 'quotes',
    'contacts', 'trash', 'settings', '__metadata'
  )),
  record_id text not null check (record_id <> ''),
  position integer not null default 0 check (position >= 0),
  payload jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, collection, record_id)
);

create index if not exists user_app_records_user_collection_order_idx
  on public.user_app_records (user_id, collection, position, record_id);

create index if not exists user_app_records_transactions_date_idx
  on public.user_app_records (user_id, (payload ->> 'data'))
  where collection = 'transactions';

alter table public.user_app_records enable row level security;
revoke all on public.user_app_records from anon, authenticated;
grant select on public.user_app_records to authenticated;

drop policy if exists "Users can read their own app records" on public.user_app_records;
create policy "Users can read their own app records"
  on public.user_app_records
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create table if not exists public.user_app_state_archive (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  source_updated_at timestamptz,
  archived_at timestamptz not null default now()
);

alter table public.user_app_state_archive enable row level security;
revoke all on public.user_app_state_archive from public, anon, authenticated;
grant select, insert on public.user_app_state_archive to service_role;

create or replace function public.prevent_user_app_archive_mutation()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  raise exception using errcode = '55000', message = 'LEGACY_ARCHIVE_IMMUTABLE';
end;
$$;

drop trigger if exists user_app_state_archive_immutable on public.user_app_state_archive;
create trigger user_app_state_archive_immutable
  before update on public.user_app_state_archive
  for each row execute function public.prevent_user_app_archive_mutation();

create table if not exists public.user_app_migration_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  revision bigint not null default 0 check (revision >= 0),
  migrated_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.user_app_migration_state enable row level security;
revoke all on public.user_app_migration_state from public, anon, authenticated;
grant all on public.user_app_migration_state to service_role;

create or replace function public.store_user_app_records(
  p_user_id uuid,
  p_data jsonb
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_collection text;
  v_value jsonb;
  v_item jsonb;
  v_record_id text;
  v_ids text[];
  v_position integer;
  v_ordinal bigint;
  v_metadata jsonb;
begin
  if p_user_id is null or coalesce(jsonb_typeof(p_data), '') <> 'object' then
    raise exception using errcode = '22023', message = 'INVALID_APP_STATE';
  end if;

  foreach v_collection in array array[
    'transactions', 'accounts', 'accountTypes', 'categories', 'budgets',
    'goals', 'recurringPayments', 'credits', 'groups', 'trips',
    'tripExpenses', 'wishlist', 'jobs', 'salaryEvents', 'payslips',
    'tfrEntries', 'assets', 'trades', 'portfolioSnapshots', 'quotes',
    'contacts', 'trash', 'settings'
  ]
  loop
    if not (p_data ? v_collection) or p_data -> v_collection = 'null'::jsonb then
      continue;
    end if;

    v_value := p_data -> v_collection;
    v_ids := array[]::text[];
    v_position := 0;

    if v_collection = any(array['budgets', 'quotes', 'settings']) then
      if jsonb_typeof(v_value) <> 'object' then
        raise exception using errcode = '22023', message = 'INVALID_APP_STATE_COLLECTION';
      end if;

      for v_record_id, v_item in
        select entry.key, entry.value
        from jsonb_each(v_value) as entry
      loop
        v_ids := array_append(v_ids, v_record_id);
        insert into public.user_app_records as current_record (
          user_id, collection, record_id, position, payload, updated_at
        )
        values (p_user_id, v_collection, v_record_id, v_position, v_item, now())
        on conflict (user_id, collection, record_id) do update
          set position = excluded.position,
              payload = excluded.payload,
              updated_at = excluded.updated_at
          where current_record.position is distinct from excluded.position
             or current_record.payload is distinct from excluded.payload;
        v_position := v_position + 1;
      end loop;
    else
      if jsonb_typeof(v_value) <> 'array' then
        raise exception using errcode = '22023', message = 'INVALID_APP_STATE_COLLECTION';
      end if;

      for v_item, v_ordinal in
        select item.value, item.ordinality
        from jsonb_array_elements(v_value) with ordinality as item(value, ordinality)
      loop
        v_record_id := case
          when v_collection = 'groups' then v_item #>> '{}'
          when v_collection = 'accountTypes' then v_item ->> 'tipo'
          when v_collection = 'portfolioSnapshots' then v_item ->> 'mese'
          else v_item ->> 'id'
        end;
        v_record_id := coalesce(
          nullif(btrim(v_record_id), ''),
          'legacy:' || md5(v_item::text) || ':' || v_ordinal::text
        );
        v_ids := array_append(v_ids, v_record_id);

        insert into public.user_app_records as current_record (
          user_id, collection, record_id, position, payload, updated_at
        )
        values (p_user_id, v_collection, v_record_id, v_position, v_item, now())
        on conflict (user_id, collection, record_id) do update
          set position = excluded.position,
              payload = excluded.payload,
              updated_at = excluded.updated_at
          where current_record.position is distinct from excluded.position
             or current_record.payload is distinct from excluded.payload;
        v_position := v_position + 1;
      end loop;
    end if;

    delete from public.user_app_records
    where user_id = p_user_id
      and collection = v_collection
      and not (record_id = any(v_ids));
  end loop;

  v_metadata := p_data - array[
    'transactions', 'accounts', 'accountTypes', 'categories', 'budgets',
    'goals', 'recurringPayments', 'credits', 'groups', 'trips',
    'tripExpenses', 'wishlist', 'jobs', 'salaryEvents', 'payslips',
    'tfrEntries', 'assets', 'trades', 'portfolioSnapshots', 'quotes',
    'contacts', 'trash', 'settings'
  ];

  if v_metadata = '{}'::jsonb then
    delete from public.user_app_records
    where user_id = p_user_id and collection = '__metadata';
  else
    insert into public.user_app_records as current_record (
      user_id, collection, record_id, position, payload, updated_at
    )
    values (p_user_id, '__metadata', 'app', 0, v_metadata, now())
    on conflict (user_id, collection, record_id) do update
      set payload = excluded.payload,
          updated_at = excluded.updated_at;
  end if;
end;
$$;

create or replace function public.ensure_user_app_relational_state(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_legacy public.user_app_state%rowtype;
begin
  if p_user_id is null then
    raise exception using errcode = '42501', message = 'AUTHENTICATION_REQUIRED';
  end if;

  insert into public.user_app_migration_state (user_id)
  values (p_user_id)
  on conflict (user_id) do nothing;

  perform 1
  from public.user_app_migration_state
  where user_id = p_user_id
  for update;

  if exists (
    select 1
    from public.user_app_records
    where user_id = p_user_id
  ) then
    return;
  end if;

  select *
    into v_legacy
  from public.user_app_state
  where user_id = p_user_id
  for update;

  if found then
    insert into public.user_app_state_archive (user_id, data, source_updated_at)
    values (p_user_id, v_legacy.data, v_legacy.updated_at)
    on conflict (user_id) do nothing;
    perform public.store_user_app_records(p_user_id, v_legacy.data);
  end if;
end;
$$;

create or replace function public.read_user_app_state_internal(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_state jsonb := '{}'::jsonb;
  v_collection text;
  v_value jsonb;
begin
  for v_collection in
    select unnest(array[
      'transactions', 'accounts', 'accountTypes', 'categories', 'budgets',
      'goals', 'recurringPayments', 'credits', 'groups', 'trips',
      'tripExpenses', 'wishlist', 'jobs', 'salaryEvents', 'payslips',
      'tfrEntries', 'assets', 'trades', 'portfolioSnapshots', 'quotes',
      'contacts', 'trash', 'settings'
    ])
  loop
    if v_collection = any(array['budgets', 'quotes', 'settings']) then
      select coalesce(jsonb_object_agg(record_id, payload order by position, record_id), '{}'::jsonb)
        into v_value
      from public.user_app_records
      where user_id = p_user_id and collection = v_collection;
    else
      select jsonb_agg(payload order by position, record_id)
        into v_value
      from public.user_app_records
      where user_id = p_user_id and collection = v_collection;
    end if;
    if v_value is not null then
      v_state := v_state || jsonb_build_object(v_collection, v_value);
    end if;
  end loop;

  select payload
    into v_value
  from public.user_app_records
  where user_id = p_user_id
    and collection = '__metadata'
    and record_id = 'app';
  if v_value is not null then
    v_state := v_state || v_value;
  end if;

  return v_state;
end;
$$;

create or replace function public.load_user_relational_state()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_user_id uuid := auth.uid();
  v_revision bigint;
  v_state jsonb;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'AUTHENTICATION_REQUIRED';
  end if;

  perform public.ensure_user_app_relational_state(v_user_id);

  select revision
    into v_revision
  from public.user_app_migration_state
  where user_id = v_user_id;

  if exists (select 1 from public.user_app_records where user_id = v_user_id)
    or exists (select 1 from public.user_app_state where user_id = v_user_id)
  then
    v_state := public.read_user_app_state_internal(v_user_id);
  end if;

  return jsonb_build_object(
    'ok', true,
    'revision', coalesce(v_revision, 0),
    'state', v_state
  );
end;
$$;

create or replace function public.save_user_relational_state(
  p_data jsonb,
  p_expected_revision bigint
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_user_id uuid := auth.uid();
  v_revision bigint;
  v_data jsonb;
  v_legacy public.user_app_state%rowtype;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'AUTHENTICATION_REQUIRED';
  end if;
  if coalesce(jsonb_typeof(p_data), '') <> 'object' then
    raise exception using errcode = '22023', message = 'INVALID_APP_STATE';
  end if;

  perform public.ensure_user_app_relational_state(v_user_id);

  select revision
    into v_revision
  from public.user_app_migration_state
  where user_id = v_user_id
  for update;

  if p_expected_revision is distinct from v_revision then
    return jsonb_build_object(
      'ok', false,
      'code', 'SYNC_CONFLICT',
      'revision', v_revision,
      'state', public.read_user_app_state_internal(v_user_id)
    );
  end if;

  select *
    into v_legacy
  from public.user_app_state
  where user_id = v_user_id
  for update;

  v_data := public.merge_user_app_state_reminder_history(
    case when found then v_legacy.data else null end,
    p_data
  );

  if not exists (
    select 1 from public.user_app_state_archive where user_id = v_user_id
  ) then
    insert into public.user_app_state_archive (user_id, data, source_updated_at)
    values (v_user_id, v_data, null)
    on conflict (user_id) do nothing;
  end if;

  perform public.store_user_app_records(v_user_id, v_data);

  insert into public.user_app_state as current_state (user_id, data, updated_at)
  values (v_user_id, v_data, now())
  on conflict (user_id) do update
    set data = excluded.data,
        updated_at = excluded.updated_at;

  update public.user_app_migration_state
  set revision = v_revision + 1,
      updated_at = now()
  where user_id = v_user_id;

  return jsonb_build_object(
    'ok', true,
    'revision', v_revision + 1,
    'updatedAt', now()
  );
end;
$$;

create or replace function public.apply_user_app_changes(
  p_upserts jsonb,
  p_deletes jsonb,
  p_expected_revision bigint
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_user_id uuid := auth.uid();
  v_revision bigint;
  v_collection text;
  v_value jsonb;
  v_item jsonb;
  v_record_id text;
  v_position integer;
  v_ordinal bigint;
  v_ids text[];
  v_data jsonb;
  v_legacy public.user_app_state%rowtype;
  v_previous_position integer;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'AUTHENTICATION_REQUIRED';
  end if;
  if coalesce(jsonb_typeof(p_upserts), '') <> 'object'
    or coalesce(jsonb_typeof(p_deletes), '') <> 'object'
  then
    raise exception using errcode = '22023', message = 'INVALID_APP_CHANGES';
  end if;

  perform public.ensure_user_app_relational_state(v_user_id);

  select revision
    into v_revision
  from public.user_app_migration_state
  where user_id = v_user_id
  for update;

  if p_expected_revision is distinct from v_revision then
    return jsonb_build_object(
      'ok', false,
      'code', 'SYNC_CONFLICT',
      'revision', v_revision,
      'state', public.read_user_app_state_internal(v_user_id)
    );
  end if;

  select *
    into v_legacy
  from public.user_app_state
  where user_id = v_user_id
  for update;

  for v_collection, v_value in
    select entry.key, entry.value
    from jsonb_each(p_upserts) as entry
  loop
    if not (v_collection = any(array[
      'transactions', 'accounts', 'accountTypes', 'categories', 'budgets',
      'goals', 'recurringPayments', 'credits', 'groups', 'trips',
      'tripExpenses', 'wishlist', 'jobs', 'salaryEvents', 'payslips',
      'tfrEntries', 'assets', 'trades', 'portfolioSnapshots', 'quotes',
      'contacts', 'trash', 'settings'
    ])) then
      raise exception using errcode = '22023', message = 'INVALID_APP_COLLECTION';
    end if;

    if v_collection = any(array['budgets', 'quotes', 'settings']) then
      if jsonb_typeof(v_value) <> 'object' then
        raise exception using errcode = '22023', message = 'INVALID_APP_CHANGES';
      end if;
      for v_record_id, v_item in
        select entry.key, entry.value
        from jsonb_each(v_value) as entry
      loop
        insert into public.user_app_records (
          user_id, collection, record_id, position, payload, updated_at
        )
        values (v_user_id, v_collection, v_record_id, 0, v_item, now())
        on conflict (user_id, collection, record_id) do update
          set payload = excluded.payload,
              updated_at = excluded.updated_at
          where user_app_records.payload is distinct from excluded.payload;
      end loop;
    else
      if jsonb_typeof(v_value) <> 'array' then
        raise exception using errcode = '22023', message = 'INVALID_APP_CHANGES';
      end if;
      for v_item, v_ordinal in
        select item.value, item.ordinality
        from jsonb_array_elements(v_value) with ordinality as item(value, ordinality)
      loop
        v_record_id := case
          when v_collection = 'groups' then v_item #>> '{}'
          when v_collection = 'accountTypes' then v_item ->> 'tipo'
          when v_collection = 'portfolioSnapshots' then v_item ->> 'mese'
          else v_item ->> 'id'
        end;
        v_record_id := coalesce(
          nullif(btrim(v_record_id), ''),
          'missing:' || (v_ordinal - 1)::text
        );
        v_position := coalesce(nullif(v_item ->> 'ordine', '')::integer, 0);
        select position
          into v_previous_position
        from public.user_app_records
        where user_id = v_user_id
          and collection = v_collection
          and record_id = v_record_id;
        if found and nullif(v_item ->> 'ordine', '') is null then
          v_position := v_previous_position;
        elsif not found and nullif(v_item ->> 'ordine', '') is null then
          select coalesce(max(position) + 1, 0)
            into v_position
          from public.user_app_records
          where user_id = v_user_id
            and collection = v_collection;
        end if;

        if v_collection = 'credits' and found then
          v_item := coalesce(
            public.merge_user_app_state_reminder_history(
              coalesce(v_legacy.data, '{}'::jsonb),
              jsonb_build_object('credits', jsonb_build_array(v_item))
            ) -> 'credits' -> 0,
            v_item
          );
        end if;

        insert into public.user_app_records (
          user_id, collection, record_id, position, payload, updated_at
        )
        values (v_user_id, v_collection, v_record_id, v_position, v_item, now())
        on conflict (user_id, collection, record_id) do update
          set position = excluded.position,
              payload = excluded.payload,
              updated_at = excluded.updated_at
          where user_app_records.position is distinct from excluded.position
             or user_app_records.payload is distinct from excluded.payload;
      end loop;
    end if;
  end loop;

  for v_collection, v_value in
    select entry.key, entry.value
    from jsonb_each(p_deletes) as entry
  loop
    if not (v_collection = any(array[
      'transactions', 'accounts', 'accountTypes', 'categories', 'budgets',
      'goals', 'recurringPayments', 'credits', 'groups', 'trips',
      'tripExpenses', 'wishlist', 'jobs', 'salaryEvents', 'payslips',
      'tfrEntries', 'assets', 'trades', 'portfolioSnapshots', 'quotes',
      'contacts', 'trash', 'settings'
    ])) or jsonb_typeof(v_value) <> 'array' then
      raise exception using errcode = '22023', message = 'INVALID_APP_CHANGES';
    end if;

    select coalesce(array_agg(value #>> '{}'), array[]::text[])
      into v_ids
    from jsonb_array_elements(v_value);
    delete from public.user_app_records
    where user_id = v_user_id
      and collection = v_collection
      and record_id = any(v_ids);
  end loop;

  v_data := public.read_user_app_state_internal(v_user_id);

  if not exists (
    select 1 from public.user_app_state_archive where user_id = v_user_id
  ) then
    insert into public.user_app_state_archive (user_id, data, source_updated_at)
    values (v_user_id, v_data, null)
    on conflict (user_id) do nothing;
  end if;

  v_data := public.merge_user_app_state_reminder_history(
    case when v_legacy.user_id is not null then v_legacy.data else null end,
    v_data
  );

  insert into public.user_app_state as current_state (user_id, data, updated_at)
  values (v_user_id, v_data, now())
  on conflict (user_id) do update
    set data = excluded.data,
        updated_at = excluded.updated_at;

  update public.user_app_migration_state
  set revision = v_revision + 1,
      updated_at = now()
  where user_id = v_user_id;

  return jsonb_build_object(
    'ok', true,
    'revision', v_revision + 1,
    'updatedAt', now()
  );
end;
$$;

create or replace function public.mirror_user_app_credit_history()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_credit jsonb;
  v_credit_id text;
  v_position integer := 0;
  v_changed boolean := false;
  v_rows integer;
begin
  if not exists (
    select 1
    from public.user_app_migration_state
    where user_id = new.user_id
  ) or coalesce(jsonb_typeof(new.data -> 'credits'), '') <> 'array' then
    return new;
  end if;

  for v_credit, v_position in
    select item.value, item.ordinality::integer
    from jsonb_array_elements(new.data -> 'credits') with ordinality as item(value, ordinality)
  loop
    v_credit_id := v_credit ->> 'id';
    if v_credit_id is not null then
      insert into public.user_app_records as current_record (
        user_id, collection, record_id, position, payload, updated_at
      )
      values (new.user_id, 'credits', v_credit_id, v_position, v_credit, now())
      on conflict (user_id, collection, record_id) do update
        set payload = excluded.payload,
            position = excluded.position,
            updated_at = excluded.updated_at
        where current_record.payload is distinct from excluded.payload
           or current_record.position is distinct from excluded.position;
      get diagnostics v_rows = row_count;
      v_changed := v_changed or v_rows > 0;
    end if;
  end loop;

  if v_changed then
    update public.user_app_migration_state
    set revision = revision + 1,
      updated_at = now()
    where user_id = new.user_id;
  end if;

  return new;
end;
$$;

drop trigger if exists user_app_state_mirror_relational_credits on public.user_app_state;
create trigger user_app_state_mirror_relational_credits
  after update of data on public.user_app_state
  for each row execute function public.mirror_user_app_credit_history();

create or replace function public.save_user_app_state(p_data jsonb)
returns timestamptz
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_updated_at timestamptz := now();
  v_user_id uuid := auth.uid();
  v_data jsonb;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'AUTHENTICATION_REQUIRED';
  end if;
  if exists (
    select 1
    from public.user_app_migration_state
    where user_id = v_user_id
  ) then
    raise exception using errcode = '55000', message = 'CLIENT_UPDATE_REQUIRED';
  end if;
  if coalesce(jsonb_typeof(p_data), '') <> 'object' then
    raise exception using errcode = '22023', message = 'INVALID_APP_STATE';
  end if;

  v_data := public.merge_user_app_state_reminder_history(null, p_data);

  insert into public.user_app_state as current_state (user_id, data, updated_at)
  values (v_user_id, v_data, v_updated_at)
  on conflict (user_id) do update
    set data = public.merge_user_app_state_reminder_history(
          current_state.data,
          excluded.data
        ),
        updated_at = excluded.updated_at
  returning updated_at into v_updated_at;

  return v_updated_at;
end;
$$;

revoke all on function public.store_user_app_records(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.ensure_user_app_relational_state(uuid) from public, anon, authenticated;
revoke all on function public.read_user_app_state_internal(uuid) from public, anon, authenticated;
revoke all on function public.prevent_user_app_archive_mutation() from public, anon, authenticated;
revoke all on function public.mirror_user_app_credit_history() from public, anon, authenticated;
revoke all on function public.load_user_relational_state() from public, anon;
revoke all on function public.save_user_relational_state(jsonb, bigint) from public, anon;
revoke all on function public.apply_user_app_changes(jsonb, jsonb, bigint) from public, anon;
grant execute on function public.load_user_relational_state() to authenticated;
grant execute on function public.apply_user_app_changes(jsonb, jsonb, bigint) to authenticated;
grant execute on function public.save_user_app_state(jsonb) to authenticated;
