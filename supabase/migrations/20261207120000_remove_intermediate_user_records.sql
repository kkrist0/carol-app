drop trigger if exists user_app_state_mirror_relational_credits on public.user_app_state;

create or replace function public.ensure_user_typed_state(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_status public.user_typed_migration_state%rowtype;
  v_legacy_data jsonb;
  v_legacy_updated_at timestamptz;
  v_source jsonb := '{}'::jsonb;
  v_metadata jsonb := '{}'::jsonb;
  v_issues jsonb := '[]'::jsonb;
  v_typed_state jsonb;
  v_has_source boolean := false;
begin
  if p_user_id is null then
    raise exception using errcode = '42501', message = 'AUTHENTICATION_REQUIRED';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));
  if to_regclass('public.user_app_state') is not null then
    select data, updated_at
      into v_legacy_data, v_legacy_updated_at
    from public.user_app_state
    where user_id = p_user_id
    for update;
  end if;

  insert into public.user_typed_migration_state (user_id)
  values (p_user_id)
  on conflict (user_id) do nothing;

  select *
    into v_status
  from public.user_typed_migration_state
  where user_id = p_user_id
  for update;

  if v_status.status = 'ready' then
    return jsonb_build_object('status', v_status.status, 'issues', '[]'::jsonb);
  end if;

  if v_legacy_data is not null then
    v_source := v_legacy_data;
    v_has_source := true;
  end if;

  if v_has_source then
    insert into public.user_app_state_archive (user_id, data, source_updated_at)
    values (
      p_user_id,
      v_source,
      v_legacy_updated_at
    )
    on conflict (user_id) do nothing;

    v_metadata := v_source - array[
      'transactions', 'accounts', 'accountTypes', 'categories', 'budgets',
      'goals', 'recurringPayments', 'credits', 'groups', 'trips',
      'tripExpenses', 'wishlist', 'jobs', 'salaryEvents', 'payslips',
      'tfrEntries', 'assets', 'trades', 'portfolioSnapshots', 'quotes',
      'contacts', 'trash', 'settings'
    ];
    update public.user_typed_migration_state
    set app_metadata = v_metadata
    where user_id = p_user_id;
  end if;

  v_issues := public.validate_user_typed_source(v_source, p_user_id);
  if jsonb_array_length(v_issues) > 0 then
    if v_status.status = 'review' then
      return jsonb_build_object('status', 'review', 'issues', v_status.issues);
    end if;
    update public.user_typed_migration_state
    set status = 'review', issues = v_issues, updated_at = now()
    where user_id = p_user_id;
    return jsonb_build_object('status', 'review', 'issues', v_issues);
  end if;

  begin
    perform public.replace_user_typed_state(p_user_id, v_source);
    v_typed_state := public.read_user_typed_state_internal(p_user_id);
    perform public.project_user_typed_state(p_user_id, v_typed_state);
  exception
    when foreign_key_violation then
      v_issues := jsonb_build_array(jsonb_build_object('code', 'foreign_key_orphans', 'count', 1));
    when unique_violation then
      v_issues := jsonb_build_array(jsonb_build_object('code', 'duplicate_ids', 'count', 1));
    when data_exception or check_violation then
      v_issues := jsonb_build_array(jsonb_build_object('code', 'malformed_values', 'count', 1));
  end;

  if jsonb_array_length(v_issues) > 0 then
    if v_status.status = 'review' then
      return jsonb_build_object('status', 'review', 'issues', v_status.issues);
    end if;
    update public.user_typed_migration_state
    set status = 'review', issues = v_issues, updated_at = now()
    where user_id = p_user_id;
    return jsonb_build_object('status', 'review', 'issues', v_issues);
  end if;

  update public.user_typed_migration_state
  set status = 'ready', issues = '[]'::jsonb, updated_at = now()
  where user_id = p_user_id;
  return jsonb_build_object('status', 'ready', 'issues', '[]'::jsonb);
end;
$$;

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

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));
  if exists (
    select 1
    from public.user_typed_migration_state
    where user_id = v_user_id and status = 'ready'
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

drop function if exists public.apply_user_app_changes(jsonb, jsonb, bigint);
drop function if exists public.save_user_relational_state(jsonb, bigint);
drop function if exists public.load_user_relational_state();
drop function if exists public.read_user_app_state_internal(uuid);
drop function if exists public.ensure_user_app_relational_state(uuid);
drop function if exists public.store_user_app_records(uuid, jsonb);
drop function if exists public.mirror_user_app_credit_history();

drop table if exists public.user_app_records;
drop table if exists public.user_app_migration_state;
