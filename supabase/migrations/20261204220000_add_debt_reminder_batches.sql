create table if not exists public.debt_reminder_batches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  idempotency_key uuid not null,
  credit_ids text[] not null check (cardinality(credit_ids) > 0),
  recipient text not null,
  status text not null default 'pending'
    check (status in ('pending', 'sent', 'failed')),
  provider text
    check (provider is null or provider in ('gmail', 'smtp', 'resend')),
  sent_at timestamptz,
  message_id text,
  error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, idempotency_key)
);

create index if not exists debt_reminder_batches_user_created_idx
  on public.debt_reminder_batches (user_id, created_at desc);

alter table public.debt_reminder_batches enable row level security;
revoke all on public.debt_reminder_batches from anon, authenticated;
grant all on public.debt_reminder_batches to service_role;

create or replace function public.claim_debt_reminder_batch(
  p_user_id uuid,
  p_credit_ids text[],
  p_idempotency_key uuid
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
  v_recipient text;
  v_person text;
  v_person_key text;
  v_credit_name text;
  v_importo numeric;
  v_riscosso numeric;
  v_remaining numeric;
  v_total numeric := 0;
  v_credits jsonb := '[]'::jsonb;
  v_credit_id text;
  v_batch_id uuid;
  v_existing public.debt_reminder_batches%rowtype;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception using errcode = '42501', message = 'SERVICE_ROLE_REQUIRED';
  end if;
  if p_user_id is null
    or p_idempotency_key is null
    or p_credit_ids is null
    or cardinality(p_credit_ids) = 0
    or exists (
      select 1
      from unnest(p_credit_ids) as requested(credit_id)
      where nullif(btrim(requested.credit_id), '') is null
    )
    or cardinality(p_credit_ids) <> (
      select count(distinct requested.credit_id)
      from unnest(p_credit_ids) as requested(credit_id)
    )
  then
    return jsonb_build_object('ok', false, 'code', 'INVALID_REQUEST');
  end if;

  select *
    into v_existing
  from public.debt_reminder_batches
  where user_id = p_user_id
    and idempotency_key = p_idempotency_key
  for update;
  if found then
    if v_existing.credit_ids <> p_credit_ids then
      return jsonb_build_object('ok', false, 'code', 'IDEMPOTENCY_CONFLICT');
    end if;
    return jsonb_build_object(
      'ok', true,
      'claimed', false,
      'batchId', v_existing.id,
      'creditIds', v_existing.credit_ids,
      'status', v_existing.status,
      'provider', v_existing.provider,
      'sentAt', v_existing.sent_at,
      'messageId', v_existing.message_id,
      'errorCode', v_existing.error_code,
      'recipient', v_existing.recipient
    );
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

  for v_credit_id in
    select requested.credit_id
    from unnest(p_credit_ids) with ordinality as requested(credit_id, position)
    order by requested.position
  loop
    select credit.value
      into v_credit
    from jsonb_array_elements(v_data -> 'credits') as credit(value)
    where credit.value ->> 'id' = v_credit_id
    limit 1;

    if v_credit is null then
      return jsonb_build_object('ok', false, 'code', 'CREDIT_NOT_FOUND');
    end if;

    v_email := nullif(btrim(v_credit ->> 'email'), '');
    if v_email is null then
      return jsonb_build_object('ok', false, 'code', 'MISSING_RECIPIENT_EMAIL');
    end if;
    v_credit_name := regexp_replace(
      btrim(coalesce(v_credit ->> 'persona', '')),
      '[[:space:]]+',
      ' ',
      'g'
    );
    if v_credit_name = '' then
      return jsonb_build_object('ok', false, 'code', 'INVALID_CREDIT_PERSON');
    end if;
    if v_recipient is null then
      v_recipient := v_email;
      v_person := v_credit_name;
      v_person_key := lower(v_credit_name);
    elsif lower(v_email) <> lower(v_recipient) then
      return jsonb_build_object('ok', false, 'code', 'MIXED_RECIPIENTS');
    elsif lower(v_credit_name) <> v_person_key then
      return jsonb_build_object('ok', false, 'code', 'MIXED_PERSON_IDENTITIES');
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

    v_account := null;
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

    v_total := v_total + v_remaining;
    v_credits := v_credits || jsonb_build_array(jsonb_build_object(
      'creditId', v_credit_id,
      'person', v_credit_name,
      'description', nullif(btrim(v_credit ->> 'descrizione'), ''),
      'remaining', v_remaining,
      'iban', v_iban
    ));
  end loop;

  insert into public.debt_reminder_batches (
    user_id,
    idempotency_key,
    credit_ids,
    recipient
  )
  values (
    p_user_id,
    p_idempotency_key,
    p_credit_ids,
    v_recipient
  )
  on conflict (user_id, idempotency_key) do nothing
  returning id into v_batch_id;

  if v_batch_id is null then
    select *
      into v_existing
    from public.debt_reminder_batches
    where user_id = p_user_id
      and idempotency_key = p_idempotency_key
    for update;

    if v_existing.credit_ids <> p_credit_ids then
      return jsonb_build_object('ok', false, 'code', 'IDEMPOTENCY_CONFLICT');
    end if;
    return jsonb_build_object(
      'ok', true,
      'claimed', false,
      'batchId', v_existing.id,
      'creditIds', v_existing.credit_ids,
      'status', v_existing.status,
      'provider', v_existing.provider,
      'sentAt', v_existing.sent_at,
      'messageId', v_existing.message_id,
      'errorCode', v_existing.error_code,
      'recipient', v_existing.recipient
    );
  end if;

  return jsonb_build_object(
    'ok', true,
    'claimed', true,
    'batchId', v_batch_id,
    'creditIds', p_credit_ids,
    'person', v_person,
    'recipient', v_recipient,
    'credits', v_credits,
    'total', v_total
  );
end;
$$;

create or replace function public.finish_debt_reminder_batch(
  p_user_id uuid,
  p_batch_id uuid,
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
  v_batch public.debt_reminder_batches%rowtype;
  v_data jsonb;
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
    into v_batch
  from public.debt_reminder_batches
  where id = p_batch_id
    and user_id = p_user_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'REMINDER_BATCH_NOT_FOUND');
  end if;
  if v_batch.status = 'sent' then
    return jsonb_build_object(
      'ok', true,
      'provider', v_batch.provider,
      'sentAt', v_batch.sent_at,
      'messageId', v_batch.message_id
    );
  end if;
  if v_batch.status <> 'pending' then
    return jsonb_build_object('ok', false, 'code', 'REMINDER_BATCH_NOT_PENDING');
  end if;

  update public.debt_reminder_batches
  set status = 'sent',
      provider = p_provider,
      sent_at = v_sent_at,
      message_id = p_message_id,
      error_code = null,
      updated_at = now()
  where id = p_batch_id
    and user_id = p_user_id;

  select data
    into v_data
  from public.user_app_state
  where user_id = p_user_id
  for update;

  if found and coalesce(jsonb_typeof(v_data -> 'credits'), '') = 'array' then
    v_history := jsonb_build_array(jsonb_build_object(
      'id', v_batch.id,
      'sentAt', v_sent_at,
      'provider', p_provider,
      'recipient', v_batch.recipient,
      'messageId', p_message_id,
      'batch', true
    ));

    select coalesce(
      jsonb_agg(
        case
          when credit.value ->> 'id' = any(v_batch.credit_ids) then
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
    from jsonb_array_elements(v_data -> 'credits') with ordinality as credit(value, position);

    update public.user_app_state
    set data = jsonb_set(v_data, '{credits}', v_updated_credits, true),
        updated_at = now()
    where user_id = p_user_id;
  end if;

  return jsonb_build_object(
    'ok', true,
    'batchId', v_batch.id,
    'provider', p_provider,
    'sentAt', v_sent_at,
    'messageId', p_message_id,
    'recipient', v_batch.recipient,
    'creditIds', v_batch.credit_ids
  );
end;
$$;

create or replace function public.fail_debt_reminder_batch(
  p_user_id uuid,
  p_batch_id uuid,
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

  update public.debt_reminder_batches
  set status = 'failed',
      error_code = left(coalesce(p_error_code, 'SEND_FAILED'), 80),
      updated_at = now()
  where id = p_batch_id
    and user_id = p_user_id
    and status = 'pending';

  return found;
end;
$$;

revoke all on function public.claim_debt_reminder_batch(uuid, text[], uuid) from public, anon, authenticated;
revoke all on function public.finish_debt_reminder_batch(uuid, uuid, text, text, timestamptz) from public, anon, authenticated;
revoke all on function public.fail_debt_reminder_batch(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.claim_debt_reminder_batch(uuid, text[], uuid) to service_role;
grant execute on function public.finish_debt_reminder_batch(uuid, uuid, text, text, timestamptz) to service_role;
grant execute on function public.fail_debt_reminder_batch(uuid, uuid, text) to service_role;
