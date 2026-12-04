alter table public.reminder_logs
  drop constraint if exists reminder_logs_provider_check;

alter table public.reminder_logs
  add constraint reminder_logs_provider_check
  check (provider is null or provider in ('gmail', 'smtp'));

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
  if p_provider is null or p_provider not in ('gmail', 'smtp') then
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
