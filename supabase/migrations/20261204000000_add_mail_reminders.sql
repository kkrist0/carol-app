create table if not exists public.user_mail_connections (
  user_id uuid primary key references auth.users (id) on delete cascade,
  gmail_email text,
  gmail_refresh_token_ciphertext text,
  gmail_status text not null default 'disconnected'
    check (gmail_status in ('disconnected', 'connected', 'expired')),
  gmail_connected_at timestamptz,
  smtp_config_ciphertext text,
  smtp_status text not null default 'disconnected'
    check (smtp_status in ('disconnected', 'connected')),
  smtp_connected_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.user_mail_connections enable row level security;
revoke all on public.user_mail_connections from anon, authenticated;
grant all on public.user_mail_connections to service_role;

create table if not exists public.reminder_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  credit_id text not null,
  source text not null default 'manual'
    check (source in ('manual', 'scheduled')),
  status text not null default 'pending'
    check (status in ('pending', 'sent', 'failed')),
  idempotency_key uuid not null,
  recipient text not null,
  provider text
    check (provider is null or provider in ('gmail', 'smtp', 'resend')),
  scheduled_for timestamptz,
  sent_at timestamptz,
  message_id text,
  error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, idempotency_key)
);

create index if not exists reminder_logs_user_credit_sent_idx
  on public.reminder_logs (user_id, credit_id, sent_at desc)
  where status = 'sent';

alter table public.reminder_logs enable row level security;
revoke all on public.reminder_logs from anon, authenticated;
grant all on public.reminder_logs to service_role;

create or replace function public.merge_user_app_state_reminder_history(
  p_existing jsonb,
  p_incoming jsonb
)
returns jsonb
language plpgsql
immutable
set search_path = pg_catalog, public
as $$
declare
  v_credit jsonb;
  v_previous_credit jsonb;
  v_credits jsonb := '[]'::jsonb;
  v_credit_id text;
begin
  if coalesce(jsonb_typeof(p_incoming -> 'credits'), '') <> 'array' then
    return p_incoming;
  end if;

  for v_credit in
    select incoming.value
    from jsonb_array_elements(p_incoming -> 'credits') as incoming(value)
  loop
    v_previous_credit := null;
    v_credit_id := v_credit ->> 'id';

    if v_credit_id is not null
      and coalesce(jsonb_typeof(p_existing -> 'credits'), '') = 'array'
    then
      select previous.value
        into v_previous_credit
      from jsonb_array_elements(p_existing -> 'credits') as previous(value)
      where previous.value ->> 'id' = v_credit_id
      limit 1;
    end if;

    v_credit := v_credit - 'remindersSent';
    if coalesce(jsonb_typeof(v_previous_credit -> 'remindersSent'), '') = 'array' then
      v_credit := jsonb_set(
        v_credit,
        '{remindersSent}',
        v_previous_credit -> 'remindersSent',
        true
      );
    end if;
    v_credits := v_credits || jsonb_build_array(v_credit);
  end loop;

  return jsonb_set(p_incoming, '{credits}', v_credits, true);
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

create or replace function public.claim_debt_reminder(
  p_user_id uuid,
  p_credit_id text,
  p_idempotency_key uuid,
  p_source text default 'manual'
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_data jsonb;
  v_credit jsonb;
  v_account jsonb;
  v_iban text;
  v_email text;
  v_importo numeric;
  v_riscosso numeric;
  v_remaining numeric;
  v_log_id uuid;
  v_existing_log public.reminder_logs%rowtype;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception using errcode = '42501', message = 'SERVICE_ROLE_REQUIRED';
  end if;
  if p_user_id is null or nullif(btrim(p_credit_id), '') is null or p_idempotency_key is null then
    return jsonb_build_object('ok', false, 'code', 'INVALID_REQUEST');
  end if;
  if p_source not in ('manual', 'scheduled') then
    return jsonb_build_object('ok', false, 'code', 'INVALID_SOURCE');
  end if;

  select state.data
    into v_data
  from public.user_app_state as state
  where state.user_id = p_user_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'USER_STATE_NOT_FOUND');
  end if;
  if coalesce(jsonb_typeof(v_data -> 'credits'), '') <> 'array' then
    return jsonb_build_object('ok', false, 'code', 'CREDIT_NOT_FOUND');
  end if;

  select credit.value
    into v_credit
  from jsonb_array_elements(v_data -> 'credits') as credit(value)
  where credit.value ->> 'id' = p_credit_id
  limit 1;

  if v_credit is null then
    return jsonb_build_object('ok', false, 'code', 'CREDIT_NOT_FOUND');
  end if;

  v_email := nullif(btrim(v_credit ->> 'email'), '');
  if v_email is null then
    return jsonb_build_object('ok', false, 'code', 'MISSING_RECIPIENT_EMAIL');
  end if;

  begin
    v_importo := (v_credit ->> 'importo')::numeric;
    v_riscosso := coalesce((v_credit ->> 'riscosso')::numeric, 0);
  exception
    when invalid_text_representation or numeric_value_out_of_range then
      return jsonb_build_object('ok', false, 'code', 'INVALID_CREDIT_AMOUNT');
  end;
  if v_importo is null or v_riscosso is null or v_importo <= v_riscosso then
    return jsonb_build_object('ok', false, 'code', 'CREDIT_CLOSED');
  end if;
  v_remaining := v_importo - v_riscosso;

  if coalesce(jsonb_typeof(v_data -> 'accounts'), '') = 'array' then
    select account.value
      into v_account
    from jsonb_array_elements(v_data -> 'accounts') with ordinality as account(value, position)
    where account.value ->> 'id' = v_credit ->> 'contoRimborso'
      and nullif(btrim(account.value ->> 'iban'), '') is not null
    order by account.position
    limit 1;

    if v_account is null then
      select account.value
        into v_account
      from jsonb_array_elements(v_data -> 'accounts') with ordinality as account(value, position)
      where nullif(btrim(account.value ->> 'iban'), '') is not null
      order by account.position
      limit 1;
    end if;
  end if;
  v_iban := nullif(btrim(v_account ->> 'iban'), '');
  if v_iban is null then
    return jsonb_build_object('ok', false, 'code', 'MISSING_REIMBURSEMENT_IBAN');
  end if;

  insert into public.reminder_logs (
    user_id,
    credit_id,
    source,
    status,
    idempotency_key,
    recipient
  )
  values (
    p_user_id,
    p_credit_id,
    p_source,
    'pending',
    p_idempotency_key,
    v_email
  )
  on conflict (user_id, idempotency_key) do nothing
  returning id into v_log_id;

  if v_log_id is null then
    select *
      into v_existing_log
    from public.reminder_logs
    where user_id = p_user_id
      and idempotency_key = p_idempotency_key;

    return jsonb_build_object(
      'ok', true,
      'claimed', false,
      'logId', v_existing_log.id,
      'status', v_existing_log.status,
      'provider', v_existing_log.provider,
      'sentAt', v_existing_log.sent_at,
      'messageId', v_existing_log.message_id,
      'errorCode', v_existing_log.error_code
    );
  end if;

  return jsonb_build_object(
    'ok', true,
    'claimed', true,
    'logId', v_log_id,
    'credit', v_credit,
    'iban', v_iban,
    'recipient', v_email,
    'remaining', v_remaining
  );
end;
$$;

create or replace function public.finish_debt_reminder(
  p_user_id uuid,
  p_log_id uuid,
  p_provider text,
  p_message_id text,
  p_sent_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_log public.reminder_logs%rowtype;
  v_data jsonb;
  v_credits jsonb;
  v_updated_credits jsonb;
  v_sent_at timestamptz := coalesce(p_sent_at, now());
  v_history jsonb;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception using errcode = '42501', message = 'SERVICE_ROLE_REQUIRED';
  end if;
  if p_provider not in ('gmail', 'smtp', 'resend') then
    return jsonb_build_object('ok', false, 'code', 'INVALID_PROVIDER');
  end if;

  select *
    into v_log
  from public.reminder_logs
  where id = p_log_id
    and user_id = p_user_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'REMINDER_LOG_NOT_FOUND');
  end if;
  if v_log.status = 'sent' then
    return jsonb_build_object(
      'ok', true,
      'provider', v_log.provider,
      'sentAt', v_log.sent_at,
      'messageId', v_log.message_id
    );
  end if;
  if v_log.status <> 'pending' then
    return jsonb_build_object('ok', false, 'code', 'REMINDER_NOT_PENDING');
  end if;

  update public.reminder_logs
  set status = 'sent',
      provider = p_provider,
      sent_at = v_sent_at,
      message_id = p_message_id,
      error_code = null,
      updated_at = now()
  where id = p_log_id
    and user_id = p_user_id;

  select data
    into v_data
  from public.user_app_state
  where user_id = p_user_id
  for update;

  if found and coalesce(jsonb_typeof(v_data -> 'credits'), '') = 'array' then
    v_credits := v_data -> 'credits';
    v_history := jsonb_build_array(jsonb_build_object(
      'id', v_log.id,
      'sentAt', v_sent_at,
      'provider', p_provider,
      'recipient', v_log.recipient,
      'messageId', p_message_id
    ));

    select coalesce(
      jsonb_agg(
        case
          when credit.value ->> 'id' = v_log.credit_id then
            jsonb_set(
              credit.value,
              '{remindersSent}',
              (case
                when coalesce(jsonb_typeof(credit.value -> 'remindersSent'), '') = 'array'
                  then credit.value -> 'remindersSent'
                else '[]'::jsonb
              end) || v_history,
              true
            )
          else credit.value
        end
        order by credit.position
      ),
      '[]'::jsonb
    )
      into v_updated_credits
    from jsonb_array_elements(v_credits) with ordinality as credit(value, position);

    update public.user_app_state
    set data = jsonb_set(v_data, '{credits}', v_updated_credits, true),
        updated_at = now()
    where user_id = p_user_id;
  end if;

  return jsonb_build_object(
    'ok', true,
    'provider', p_provider,
    'sentAt', v_sent_at,
    'messageId', p_message_id
  );
end;
$$;

create or replace function public.fail_debt_reminder(
  p_user_id uuid,
  p_log_id uuid,
  p_error_code text
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if auth.role() is distinct from 'service_role' then
    raise exception using errcode = '42501', message = 'SERVICE_ROLE_REQUIRED';
  end if;

  update public.reminder_logs
  set status = 'failed',
      error_code = left(coalesce(p_error_code, 'SEND_FAILED'), 80),
      updated_at = now()
  where id = p_log_id
    and user_id = p_user_id
    and status = 'pending';

  return found;
end;
$$;

revoke insert, update on public.user_app_state from authenticated;
grant select, delete on public.user_app_state to authenticated;
revoke all on function public.merge_user_app_state_reminder_history(jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.save_user_app_state(jsonb) from public, anon, authenticated;
revoke all on function public.claim_debt_reminder(uuid, text, uuid, text) from public, anon, authenticated;
revoke all on function public.finish_debt_reminder(uuid, uuid, text, text, timestamptz) from public, anon, authenticated;
revoke all on function public.fail_debt_reminder(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.save_user_app_state(jsonb) to authenticated;
grant execute on function public.claim_debt_reminder(uuid, text, uuid, text) to service_role;
grant execute on function public.finish_debt_reminder(uuid, uuid, text, text, timestamptz) to service_role;
grant execute on function public.fail_debt_reminder(uuid, uuid, text) to service_role;
