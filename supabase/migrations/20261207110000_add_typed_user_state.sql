create table if not exists public.user_typed_migration_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'ready', 'review')),
  revision bigint not null default 0 check (revision >= 0),
  issues jsonb not null default '[]'::jsonb check (jsonb_typeof(issues) = 'array'),
  app_metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(app_metadata) = 'object'),
  updated_at timestamptz not null default now()
);

insert into public.user_typed_migration_state (user_id)
select legacy.user_id
from (
  select user_id from public.user_app_state
  union
  select user_id from public.user_app_records
) as legacy
on conflict (user_id) do nothing;

create table if not exists public.user_transactions (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  position integer not null default 0 check (position >= 0),
  transaction_date date,
  type text,
  category_id text,
  subcategory text,
  amount numeric,
  account_id text,
  destination_account_id text,
  method text,
  note text,
  tags text[] not null default '{}',
  group_name text,
  deleted_at timestamptz,
  company text,
  trip_expense_id text,
  trip_id text,
  primary key (user_id, id)
);

create table if not exists public.user_accounts (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  position integer not null default 0 check (position >= 0),
  name text,
  type text,
  icon text,
  color text,
  opening_balance numeric,
  iban text,
  deleted_at timestamptz,
  primary key (user_id, id)
);

create table if not exists public.user_account_types (
  user_id uuid not null references auth.users (id) on delete cascade,
  type_name text not null,
  position integer not null default 0 check (position >= 0),
  icon text,
  primary key (user_id, type_name)
);

create table if not exists public.user_categories (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  position integer not null default 0 check (position >= 0),
  name text,
  group_name text,
  icon text,
  color text,
  subcategories text[] not null default '{}',
  sort_order numeric,
  deleted_at timestamptz,
  primary key (user_id, id)
);

create table if not exists public.user_category_groups (
  user_id uuid not null references auth.users (id) on delete cascade,
  group_name text not null,
  position integer not null default 0 check (position >= 0),
  primary key (user_id, group_name)
);

create table if not exists public.user_budgets (
  user_id uuid not null references auth.users (id) on delete cascade,
  category_id text not null,
  subcategory text not null default '',
  has_subcategory boolean not null default false,
  amount numeric,
  primary key (user_id, category_id, has_subcategory, subcategory)
);

create table if not exists public.user_goals (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  position integer not null default 0 check (position >= 0),
  name text,
  target numeric,
  saved numeric,
  color text,
  primary key (user_id, id)
);

create table if not exists public.user_recurring_payments (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  position integer not null default 0 check (position >= 0),
  name text,
  amount numeric,
  frequency text,
  next_date date,
  category_id text,
  account_id text,
  active boolean,
  installments_remaining numeric,
  subcategory text,
  company text,
  primary key (user_id, id)
);

create table if not exists public.user_credits (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  position integer not null default 0 check (position >= 0),
  person text,
  description text,
  amount numeric,
  received numeric,
  due_date date,
  note text,
  transaction_id text,
  email text,
  reimbursement_account_id text,
  contact_id text,
  primary key (user_id, id)
);

create table if not exists public.user_credit_reminder_history (
  user_id uuid not null references auth.users (id) on delete cascade,
  credit_id text not null,
  entry_id text not null,
  position integer not null default 0 check (position >= 0),
  sent_at timestamptz,
  provider text,
  recipient text,
  message_id text,
  batch boolean not null default false,
  primary key (user_id, credit_id, entry_id)
);

create table if not exists public.user_contacts (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  position integer not null default 0 check (position >= 0),
  first_name text,
  last_name text,
  email text,
  phone text,
  primary key (user_id, id)
);

create table if not exists public.user_trips (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  position integer not null default 0 check (position >= 0),
  name text,
  country text,
  city text,
  latitude numeric,
  longitude numeric,
  departure_date date,
  return_date date,
  people numeric,
  description text,
  color text,
  icon text,
  cover text,
  cover_auto boolean,
  photos text[] not null default '{}',
  budget numeric,
  currency text,
  sync_finance boolean,
  note text,
  primary key (user_id, id)
);

create table if not exists public.user_trip_expenses (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  trip_id text not null,
  position integer not null default 0 check (position >= 0),
  expense_date date,
  category text,
  amount numeric,
  description text,
  payment_method text,
  account_id text,
  note text,
  receipt text,
  primary key (user_id, id)
);

create table if not exists public.user_wishlist (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  position integer not null default 0 check (position >= 0),
  name text,
  country text,
  city text,
  latitude numeric,
  longitude numeric,
  priority text,
  estimated_cost numeric,
  note text,
  link text,
  photo text,
  primary key (user_id, id)
);

create table if not exists public.user_jobs (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  position integer not null default 0 check (position >= 0),
  company text,
  role text,
  contract text,
  level text,
  hire_date date,
  end_date date,
  annual_salary numeric,
  installments numeric,
  monthly_net numeric,
  monthly_gross numeric,
  tfr_in_company boolean,
  note text,
  deleted_at timestamptz,
  primary key (user_id, id)
);

create table if not exists public.user_salary_events (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  position integer not null default 0 check (position >= 0),
  job_id text,
  event_date date,
  type text,
  amount numeric,
  salary_after numeric,
  note text,
  primary key (user_id, id)
);

create table if not exists public.user_payslips (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  position integer not null default 0 check (position >= 0),
  job_id text,
  month text,
  annual_salary numeric,
  gross numeric,
  net numeric,
  bonus numeric,
  overtime numeric,
  reimbursements numeric,
  award numeric,
  thirteenth_month numeric,
  fourteenth_month numeric,
  other_income numeric,
  deductions numeric,
  tfr numeric,
  generated boolean,
  cedolino_metadata jsonb check (cedolino_metadata is null or jsonb_typeof(cedolino_metadata) = 'object'),
  note text,
  primary key (user_id, id)
);

create table if not exists public.user_tfr_entries (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  position integer not null default 0 check (position >= 0),
  month text,
  accrued numeric,
  revaluation numeric,
  advance numeric,
  liquidation numeric,
  manual boolean,
  note text,
  primary key (user_id, id)
);

create table if not exists public.user_assets (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  position integer not null default 0 check (position >= 0),
  name text,
  ticker text,
  isin text,
  type text,
  market text,
  currency text,
  broker text,
  area text,
  sector text,
  note text,
  primary key (user_id, id)
);

create table if not exists public.user_trades (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  asset_id text not null,
  position integer not null default 0 check (position >= 0),
  trade_date date,
  type text,
  quantity numeric,
  price numeric,
  commissions numeric,
  note text,
  primary key (user_id, id)
);

create table if not exists public.user_asset_quotes (
  user_id uuid not null references auth.users (id) on delete cascade,
  asset_id text not null,
  price numeric,
  daily_change numeric,
  quoted_at timestamptz,
  source text,
  primary key (user_id, asset_id)
);

create table if not exists public.user_quote_history (
  user_id uuid not null references auth.users (id) on delete cascade,
  asset_id text not null,
  position integer not null check (position >= 0),
  quote_date date,
  price numeric,
  primary key (user_id, asset_id, position)
);

create table if not exists public.user_portfolio_snapshots (
  user_id uuid not null references auth.users (id) on delete cascade,
  month text not null,
  position integer not null default 0 check (position >= 0),
  value numeric,
  note text,
  primary key (user_id, month)
);

create table if not exists public.user_settings (
  user_id uuid not null references auth.users (id) on delete cascade,
  setting_key text not null,
  value jsonb,
  primary key (user_id, setting_key)
);

create table if not exists public.user_deleted_records (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  position integer not null default 0 check (position >= 0),
  entity_type text,
  original_id text,
  deleted_at timestamptz,
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  primary key (user_id, id)
);

alter table public.user_transactions
  add constraint user_transactions_account_fk
    foreign key (user_id, account_id) references public.user_accounts (user_id, id)
    deferrable initially deferred,
  add constraint user_transactions_destination_account_fk
    foreign key (user_id, destination_account_id) references public.user_accounts (user_id, id)
    deferrable initially deferred,
  add constraint user_transactions_category_fk
    foreign key (user_id, category_id) references public.user_categories (user_id, id)
    deferrable initially deferred;
alter table public.user_recurring_payments
  add constraint user_recurring_payments_account_fk
    foreign key (user_id, account_id) references public.user_accounts (user_id, id)
    deferrable initially deferred,
  add constraint user_recurring_payments_category_fk
    foreign key (user_id, category_id) references public.user_categories (user_id, id)
    deferrable initially deferred;
alter table public.user_credits
  add constraint user_credits_reimbursement_account_fk
    foreign key (user_id, reimbursement_account_id) references public.user_accounts (user_id, id)
    deferrable initially deferred,
  add constraint user_credits_contact_fk
    foreign key (user_id, contact_id) references public.user_contacts (user_id, id)
    deferrable initially deferred;
alter table public.user_trip_expenses
  add constraint user_trip_expenses_trip_fk
    foreign key (user_id, trip_id) references public.user_trips (user_id, id)
    deferrable initially deferred,
  add constraint user_trip_expenses_account_fk
    foreign key (user_id, account_id) references public.user_accounts (user_id, id)
    deferrable initially deferred;
alter table public.user_salary_events
  add constraint user_salary_events_job_fk
    foreign key (user_id, job_id) references public.user_jobs (user_id, id)
    deferrable initially deferred;
alter table public.user_payslips
  add constraint user_payslips_job_fk
    foreign key (user_id, job_id) references public.user_jobs (user_id, id)
    deferrable initially deferred;
alter table public.user_trades
  add constraint user_trades_asset_fk
    foreign key (user_id, asset_id) references public.user_assets (user_id, id)
    deferrable initially deferred;
alter table public.user_asset_quotes
  add constraint user_asset_quotes_asset_fk
    foreign key (user_id, asset_id) references public.user_assets (user_id, id)
    deferrable initially deferred;
alter table public.user_quote_history
  add constraint user_quote_history_asset_fk
    foreign key (user_id, asset_id) references public.user_assets (user_id, id)
    deferrable initially deferred;

create index if not exists user_transactions_user_date_idx
  on public.user_transactions (user_id, transaction_date desc);
create index if not exists user_transactions_user_account_date_idx
  on public.user_transactions (user_id, account_id, transaction_date desc);
create index if not exists user_transactions_user_category_idx
  on public.user_transactions (user_id, category_id);
create index if not exists user_recurring_payments_user_account_idx
  on public.user_recurring_payments (user_id, account_id);
create index if not exists user_recurring_payments_user_category_idx
  on public.user_recurring_payments (user_id, category_id);
create index if not exists user_credits_user_due_date_idx
  on public.user_credits (user_id, due_date);
create index if not exists user_credits_user_account_idx
  on public.user_credits (user_id, reimbursement_account_id);
create index if not exists user_credits_user_contact_idx
  on public.user_credits (user_id, contact_id);
create index if not exists user_credit_reminder_history_credit_sent_idx
  on public.user_credit_reminder_history (user_id, credit_id, sent_at desc);
create index if not exists user_trip_expenses_user_trip_date_idx
  on public.user_trip_expenses (user_id, trip_id, expense_date desc);
create index if not exists user_trip_expenses_user_account_idx
  on public.user_trip_expenses (user_id, account_id);
create index if not exists user_trades_user_asset_date_idx
  on public.user_trades (user_id, asset_id, trade_date desc);
create index if not exists user_salary_events_user_job_date_idx
  on public.user_salary_events (user_id, job_id, event_date desc);
create index if not exists user_payslips_user_month_idx
  on public.user_payslips (user_id, month);
create index if not exists user_payslips_user_job_idx
  on public.user_payslips (user_id, job_id);
create index if not exists user_quote_history_user_asset_date_idx
  on public.user_quote_history (user_id, asset_id, quote_date desc);
create index if not exists user_deleted_records_user_deleted_at_idx
  on public.user_deleted_records (user_id, deleted_at desc);

do $$
declare
  v_table text;
  v_using text;
begin
  foreach v_table in array array[
    'user_typed_migration_state',
    'user_transactions', 'user_accounts', 'user_account_types', 'user_categories',
    'user_category_groups', 'user_budgets', 'user_goals', 'user_recurring_payments',
    'user_credits', 'user_credit_reminder_history', 'user_contacts', 'user_trips',
    'user_trip_expenses', 'user_wishlist', 'user_jobs', 'user_salary_events',
    'user_payslips', 'user_tfr_entries', 'user_assets', 'user_trades',
    'user_asset_quotes', 'user_quote_history', 'user_portfolio_snapshots',
    'user_settings', 'user_deleted_records'
  ]
  loop
    execute format('alter table public.%I enable row level security', v_table);
    execute format('revoke all on public.%I from public, anon, authenticated', v_table);
    if v_table = 'user_transactions' then
      execute format('grant select on public.%I to authenticated', v_table);
    end if;
    if not exists (
      select 1
      from pg_policies
      where schemaname = 'public'
        and tablename = v_table
        and policyname = 'Users can access their own typed data'
    ) then
      v_using := '(select auth.uid()) = user_id';
      if v_table = any(array['user_accounts', 'user_categories', 'user_jobs']) then
        v_using := v_using || ' and deleted_at is null';
      end if;
      execute format(
        'create policy "Users can access their own typed data" on public.%I for select to authenticated using (%s)',
        v_table,
        v_using
      );
    end if;
  end loop;
end;
$$;

create or replace function public.validate_user_typed_source(p_state jsonb, p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_arrays text[] := array[
    'transactions', 'accounts', 'accountTypes', 'categories', 'groups', 'goals',
    'recurringPayments', 'credits', 'contacts', 'trips', 'tripExpenses',
    'wishlist', 'jobs', 'salaryEvents', 'payslips', 'tfrEntries', 'assets',
    'trades', 'portfolioSnapshots', 'trash'
  ];
  v_maps text[] := array['budgets', 'quotes', 'settings'];
  v_collection text;
  v_items jsonb;
  v_item jsonb;
  v_history jsonb;
  v_key text;
  v_shape_count integer := 0;
  v_id_count integer := 0;
  v_duplicate_count integer := 0;
  v_orphan_count integer := 0;
  v_count integer;
  v_issues jsonb := '[]'::jsonb;
begin
  foreach v_collection in array v_arrays
  loop
    v_items := p_state -> v_collection;
    if v_items is not null and jsonb_typeof(v_items) <> 'array' then
      v_shape_count := v_shape_count + 1;
    end if;
  end loop;
  foreach v_collection in array v_maps
  loop
    v_items := p_state -> v_collection;
    if v_items is not null and jsonb_typeof(v_items) <> 'object' then
      v_shape_count := v_shape_count + 1;
    end if;
  end loop;
  if coalesce(jsonb_typeof(p_state -> 'quotes'), '') = 'object' then
    for v_item in
      select quote.value from jsonb_each(p_state -> 'quotes') as quote(key, value)
    loop
      if jsonb_typeof(v_item) <> 'object'
        or (v_item ? 'storico' and jsonb_typeof(v_item -> 'storico') not in ('array', 'null'))
      then
        v_shape_count := v_shape_count + 1;
      elsif jsonb_typeof(v_item -> 'storico') = 'array' and exists (
        select 1
        from jsonb_array_elements(v_item -> 'storico') as history(value)
        where jsonb_typeof(history.value) <> 'object'
      ) then
        v_shape_count := v_shape_count + 1;
      end if;
    end loop;
  end if;
  if coalesce(jsonb_typeof(p_state -> 'transactions'), '') = 'array' then
    select v_shape_count + count(*)::integer into v_shape_count
    from jsonb_array_elements(p_state -> 'transactions') as item(value)
    where item.value ? 'tags'
      and jsonb_typeof(item.value -> 'tags') not in ('array', 'null');
    if coalesce(jsonb_typeof(p_state -> 'transactions'), '') = 'array' then
      select v_shape_count + count(*)::integer into v_shape_count
      from jsonb_array_elements(p_state -> 'transactions') as item(value)
      cross join lateral jsonb_array_elements(
        case when jsonb_typeof(item.value -> 'tags') = 'array'
          then item.value -> 'tags' else '[]'::jsonb end
      ) as tag(value)
      where jsonb_typeof(tag.value) <> 'string';
    end if;
  end if;
  if coalesce(jsonb_typeof(p_state -> 'categories'), '') = 'array' then
    select v_shape_count + count(*)::integer into v_shape_count
    from jsonb_array_elements(p_state -> 'categories') as item(value)
    where item.value ? 'sottocategorie'
      and jsonb_typeof(item.value -> 'sottocategorie') not in ('array', 'null');
    select v_shape_count + count(*)::integer into v_shape_count
    from jsonb_array_elements(p_state -> 'categories') as item(value)
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(item.value -> 'sottocategorie') = 'array'
        then item.value -> 'sottocategorie' else '[]'::jsonb end
    ) as subcategory(value)
    where jsonb_typeof(subcategory.value) <> 'string';
  end if;
  if coalesce(jsonb_typeof(p_state -> 'trips'), '') = 'array' then
    select v_shape_count + count(*)::integer into v_shape_count
    from jsonb_array_elements(p_state -> 'trips') as item(value)
    where item.value ? 'foto' and jsonb_typeof(item.value -> 'foto') not in ('array', 'null');
    select v_shape_count + count(*)::integer into v_shape_count
    from jsonb_array_elements(p_state -> 'trips') as item(value)
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(item.value -> 'foto') = 'array'
        then item.value -> 'foto' else '[]'::jsonb end
    ) as photo(value)
    where jsonb_typeof(photo.value) <> 'string';
  end if;
  if coalesce(jsonb_typeof(p_state -> 'payslips'), '') = 'array' then
    select v_shape_count + count(*)::integer into v_shape_count
    from jsonb_array_elements(p_state -> 'payslips') as item(value)
    where item.value ? 'cedolino'
      and jsonb_typeof(item.value -> 'cedolino') not in ('object', 'null');
  end if;
  if v_shape_count > 0 then
    return jsonb_build_array(jsonb_build_object('code', 'invalid_collection_shape', 'count', v_shape_count));
  end if;

  foreach v_collection in array v_arrays
  loop
    v_items := p_state -> v_collection;
    if v_items is null or jsonb_typeof(v_items) = 'null' then
      continue;
    end if;

    for v_item in select entry.value from jsonb_array_elements(v_items) as entry(value)
    loop
      if v_collection = 'groups' then
        v_key := v_item #>> '{}';
        if jsonb_typeof(v_item) <> 'string' or nullif(btrim(v_key), '') is null then
          v_id_count := v_id_count + 1;
        end if;
      else
        v_key := case
          when v_collection = 'accountTypes' then v_item ->> 'tipo'
          when v_collection = 'portfolioSnapshots' then v_item ->> 'mese'
          else v_item ->> 'id'
        end;
        if jsonb_typeof(v_item) <> 'object' or nullif(btrim(v_key), '') is null then
          v_id_count := v_id_count + 1;
        end if;
      end if;
    end loop;

    select coalesce(sum(duplicate_ids.row_count - 1), 0)::integer
      into v_count
    from (
      select case
        when v_collection = 'groups' then entry.value #>> '{}'
        when v_collection = 'accountTypes' then entry.value ->> 'tipo'
        when v_collection = 'portfolioSnapshots' then entry.value ->> 'mese'
        else entry.value ->> 'id'
      end as source_id, count(*) as row_count
      from jsonb_array_elements(v_items) as entry(value)
      group by source_id
      having count(*) > 1
    ) as duplicate_ids;
    v_duplicate_count := v_duplicate_count + v_count;
  end loop;

  foreach v_collection in array v_maps
  loop
    v_items := p_state -> v_collection;
    if v_items is null or jsonb_typeof(v_items) = 'null' then
      continue;
    end if;
    select count(*)::integer
      into v_count
    from jsonb_object_keys(v_items) as entry(key)
    where nullif(btrim(case
      when v_collection = 'budgets' and strpos(entry.key, '::') > 0
        then substring(entry.key from 1 for strpos(entry.key, '::') - 1)
      else entry.key
    end), '') is null;
    v_id_count := v_id_count + v_count;
  end loop;

  if coalesce(jsonb_typeof(p_state -> 'credits'), '') = 'array' then
    for v_item in
      select entry.value from jsonb_array_elements(p_state -> 'credits') as entry(value)
    loop
      v_history := v_item -> 'remindersSent';
      if v_history is null or jsonb_typeof(v_history) = 'null' then
        continue;
      end if;
      if jsonb_typeof(v_history) <> 'array' then
        v_shape_count := v_shape_count + 1;
        continue;
      end if;
      select count(*)::integer
        into v_count
      from jsonb_array_elements(v_history) as entry(value)
      where jsonb_typeof(entry.value) <> 'object'
        or nullif(btrim(entry.value ->> 'id'), '') is null;
      v_id_count := v_id_count + v_count;
      select coalesce(sum(duplicate_ids.row_count - 1), 0)::integer
        into v_count
      from (
        select entry.value ->> 'id' as source_id, count(*) as row_count
        from jsonb_array_elements(v_history) as entry(value)
        group by source_id
        having count(*) > 1
      ) as duplicate_ids;
      v_duplicate_count := v_duplicate_count + v_count;
    end loop;
  end if;
  if v_shape_count > 0 then
    return jsonb_build_array(jsonb_build_object('code', 'invalid_collection_shape', 'count', v_shape_count));
  end if;

  if coalesce(jsonb_typeof(p_state -> 'transactions'), '') = 'array' then
    select count(*)::integer
      into v_count
    from jsonb_array_elements(p_state -> 'transactions') as transaction_row(value)
    where (
      nullif(btrim(transaction_row.value ->> 'conto'), '') is not null
      and not exists (
        select 1 from jsonb_array_elements(coalesce(p_state -> 'accounts', '[]'::jsonb)) as account(value)
        where account.value ->> 'id' = transaction_row.value ->> 'conto'
      )
      and not exists (
        select 1 from public.user_accounts as account
        where account.user_id = p_user_id
          and account.id = transaction_row.value ->> 'conto'
          and account.deleted_at is not null
      )
    ) or (
      nullif(btrim(transaction_row.value ->> 'contoDest'), '') is not null
      and not exists (
        select 1 from jsonb_array_elements(coalesce(p_state -> 'accounts', '[]'::jsonb)) as account(value)
        where account.value ->> 'id' = transaction_row.value ->> 'contoDest'
      )
      and not exists (
        select 1 from public.user_accounts as account
        where account.user_id = p_user_id
          and account.id = transaction_row.value ->> 'contoDest'
          and account.deleted_at is not null
      )
    ) or (
      nullif(btrim(transaction_row.value ->> 'categoria'), '') is not null
      and not exists (
        select 1 from jsonb_array_elements(coalesce(p_state -> 'categories', '[]'::jsonb)) as category(value)
        where category.value ->> 'id' = transaction_row.value ->> 'categoria'
      )
      and not exists (
        select 1 from public.user_categories as category
        where category.user_id = p_user_id
          and category.id = transaction_row.value ->> 'categoria'
          and category.deleted_at is not null
      )
    );
    v_orphan_count := v_orphan_count + v_count;
  end if;
  if coalesce(jsonb_typeof(p_state -> 'recurringPayments'), '') = 'array' then
    select count(*)::integer
      into v_count
    from jsonb_array_elements(p_state -> 'recurringPayments') as payment(value)
    where (
      nullif(btrim(payment.value ->> 'conto'), '') is not null
      and not exists (
        select 1 from jsonb_array_elements(coalesce(p_state -> 'accounts', '[]'::jsonb)) as account(value)
        where account.value ->> 'id' = payment.value ->> 'conto'
      )
      and not exists (
        select 1 from public.user_accounts as account
        where account.user_id = p_user_id
          and account.id = payment.value ->> 'conto'
          and account.deleted_at is not null
      )
    ) or (
      nullif(btrim(payment.value ->> 'categoria'), '') is not null
      and not exists (
        select 1 from jsonb_array_elements(coalesce(p_state -> 'categories', '[]'::jsonb)) as category(value)
        where category.value ->> 'id' = payment.value ->> 'categoria'
      )
      and not exists (
        select 1 from public.user_categories as category
        where category.user_id = p_user_id
          and category.id = payment.value ->> 'categoria'
          and category.deleted_at is not null
      )
    );
    v_orphan_count := v_orphan_count + v_count;
  end if;
  if coalesce(jsonb_typeof(p_state -> 'credits'), '') = 'array' then
    select count(*)::integer
      into v_count
    from jsonb_array_elements(p_state -> 'credits') as credit(value)
    where (
      nullif(btrim(credit.value ->> 'contoRimborso'), '') is not null
      and not exists (
        select 1 from jsonb_array_elements(coalesce(p_state -> 'accounts', '[]'::jsonb)) as account(value)
        where account.value ->> 'id' = credit.value ->> 'contoRimborso'
      )
      and not exists (
        select 1 from public.user_accounts as account
        where account.user_id = p_user_id
          and account.id = credit.value ->> 'contoRimborso'
          and account.deleted_at is not null
      )
    ) or (
      nullif(btrim(credit.value ->> 'contattoId'), '') is not null
      and not exists (
        select 1 from jsonb_array_elements(coalesce(p_state -> 'contacts', '[]'::jsonb)) as contact(value)
        where contact.value ->> 'id' = credit.value ->> 'contattoId'
      )
    );
    v_orphan_count := v_orphan_count + v_count;
  end if;
  if coalesce(jsonb_typeof(p_state -> 'tripExpenses'), '') = 'array' then
    select count(*)::integer
      into v_count
    from jsonb_array_elements(p_state -> 'tripExpenses') as expense(value)
    where nullif(btrim(expense.value ->> 'tripId'), '') is null
      or not exists (
        select 1
        from jsonb_array_elements(coalesce(p_state -> 'trips', '[]'::jsonb)) as trip(value)
        where trip.value ->> 'id' = expense.value ->> 'tripId'
      )
      or (
        nullif(btrim(expense.value ->> 'conto'), '') is not null
        and not exists (
          select 1 from jsonb_array_elements(coalesce(p_state -> 'accounts', '[]'::jsonb)) as account(value)
          where account.value ->> 'id' = expense.value ->> 'conto'
        )
        and not exists (
          select 1 from public.user_accounts as account
          where account.user_id = p_user_id
            and account.id = expense.value ->> 'conto'
            and account.deleted_at is not null
        )
      );
    v_orphan_count := v_orphan_count + v_count;
  end if;
  if coalesce(jsonb_typeof(p_state -> 'salaryEvents'), '') = 'array' then
    select count(*)::integer
      into v_count
    from jsonb_array_elements(p_state -> 'salaryEvents') as salary_event(value)
    where nullif(btrim(salary_event.value ->> 'jobId'), '') is not null
      and not exists (
        select 1 from jsonb_array_elements(coalesce(p_state -> 'jobs', '[]'::jsonb)) as job(value)
        where job.value ->> 'id' = salary_event.value ->> 'jobId'
      )
      and not exists (
        select 1 from public.user_jobs as job
        where job.user_id = p_user_id
          and job.id = salary_event.value ->> 'jobId'
          and job.deleted_at is not null
      );
    v_orphan_count := v_orphan_count + v_count;
  end if;
  if coalesce(jsonb_typeof(p_state -> 'payslips'), '') = 'array' then
    select count(*)::integer
      into v_count
    from jsonb_array_elements(p_state -> 'payslips') as payslip(value)
    where nullif(btrim(payslip.value ->> 'jobId'), '') is not null
      and not exists (
        select 1 from jsonb_array_elements(coalesce(p_state -> 'jobs', '[]'::jsonb)) as job(value)
        where job.value ->> 'id' = payslip.value ->> 'jobId'
      )
      and not exists (
        select 1 from public.user_jobs as job
        where job.user_id = p_user_id
          and job.id = payslip.value ->> 'jobId'
          and job.deleted_at is not null
      );
    v_orphan_count := v_orphan_count + v_count;
  end if;
  if coalesce(jsonb_typeof(p_state -> 'trades'), '') = 'array' then
    select count(*)::integer
      into v_count
    from jsonb_array_elements(p_state -> 'trades') as trade(value)
    where nullif(btrim(trade.value ->> 'assetId'), '') is null
      or not exists (
        select 1
        from jsonb_array_elements(coalesce(p_state -> 'assets', '[]'::jsonb)) as asset(value)
        where asset.value ->> 'id' = trade.value ->> 'assetId'
      );
    v_orphan_count := v_orphan_count + v_count;
  end if;
  if coalesce(jsonb_typeof(p_state -> 'quotes'), '') = 'object' then
    select count(*)::integer
      into v_count
    from jsonb_object_keys(p_state -> 'quotes') as quote(asset_id)
    where nullif(btrim(quote.asset_id), '') is null
      or not exists (
      select 1
      from jsonb_array_elements(coalesce(p_state -> 'assets', '[]'::jsonb)) as asset(value)
      where asset.value ->> 'id' = quote.asset_id
    );
    v_orphan_count := v_orphan_count + v_count;
  end if;

  if v_id_count > 0 then
    v_issues := v_issues || jsonb_build_array(jsonb_build_object('code', 'malformed_ids', 'count', v_id_count));
  end if;
  if v_duplicate_count > 0 then
    v_issues := v_issues || jsonb_build_array(jsonb_build_object('code', 'duplicate_ids', 'count', v_duplicate_count));
  end if;
  if v_orphan_count > 0 then
    v_issues := v_issues || jsonb_build_array(jsonb_build_object('code', 'foreign_key_orphans', 'count', v_orphan_count));
  end if;
  return v_issues;
end;
$$;

create or replace function public.read_user_typed_state_internal(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_state jsonb;
  v_metadata jsonb;
begin
  select app_metadata into v_metadata
  from public.user_typed_migration_state
  where user_id = p_user_id;

  select coalesce(v_metadata, '{}'::jsonb) || jsonb_build_object(
    'transactions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'data', transaction_date, 'tipo', type, 'categoria', category_id,
        'sottocategoria', subcategory, 'importo', amount, 'conto', account_id,
        'contoDest', destination_account_id, 'metodo', method, 'note', note,
        'tags', to_jsonb(tags), 'gruppo', group_name, 'deletedAt', deleted_at,
        'compagnia', company, 'tripExpenseId', trip_expense_id, 'tripId', trip_id
      ) order by position, id)
      from public.user_transactions where user_id = p_user_id
    ), '[]'::jsonb),
    'accounts', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'nome', name, 'tipo', type, 'icona', icon, 'colore', color,
        'saldoIniziale', opening_balance, 'iban', iban
      ) order by position, id)
      from public.user_accounts where user_id = p_user_id and deleted_at is null
    ), '[]'::jsonb),
    'accountTypes', coalesce((
      select jsonb_agg(jsonb_build_object('tipo', type_name, 'icona', icon) order by position, type_name)
      from public.user_account_types where user_id = p_user_id
    ), '[]'::jsonb),
    'categories', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'nome', name, 'gruppo', group_name, 'icona', icon,
        'colore', color, 'sottocategorie', to_jsonb(subcategories), 'ordine', sort_order
      ) order by position, id)
      from public.user_categories where user_id = p_user_id and deleted_at is null
    ), '[]'::jsonb),
    'groups', coalesce((
      select jsonb_agg(to_jsonb(group_name) order by position, group_name)
      from public.user_category_groups where user_id = p_user_id
    ), '[]'::jsonb),
    'budgets', coalesce((
      select jsonb_object_agg(
        case when has_subcategory then category_id || '::' || subcategory else category_id end,
        amount
      )
      from public.user_budgets where user_id = p_user_id
    ), '{}'::jsonb),
    'goals', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'nome', name, 'target', target, 'salvato', saved, 'colore', color
      ) order by position, id)
      from public.user_goals where user_id = p_user_id
    ), '[]'::jsonb),
    'recurringPayments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'nome', name, 'importo', amount, 'frequenza', frequency,
        'prossimaData', next_date, 'categoria', category_id, 'conto', account_id,
        'attivo', active, 'rateRimanenti', installments_remaining,
        'sottocategoria', subcategory, 'compagnia', company
      ) order by position, id)
      from public.user_recurring_payments where user_id = p_user_id
    ), '[]'::jsonb),
    'credits', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', credit.id, 'persona', credit.person, 'descrizione', credit.description,
        'importo', credit.amount, 'riscosso', credit.received, 'scadenza', credit.due_date,
        'note', credit.note, 'movimentoId', credit.transaction_id, 'email', credit.email,
        'contoRimborso', credit.reimbursement_account_id, 'contattoId', credit.contact_id,
        'remindersSent', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', history.entry_id, 'sentAt', history.sent_at, 'provider', history.provider,
            'recipient', history.recipient, 'messageId', history.message_id, 'batch', history.batch
          ) order by history.position, history.entry_id)
          from public.user_credit_reminder_history as history
          where history.user_id = credit.user_id and history.credit_id = credit.id
        ), '[]'::jsonb)
      ) order by credit.position, credit.id)
      from public.user_credits as credit where credit.user_id = p_user_id
    ), '[]'::jsonb),
    'contacts', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'nome', first_name, 'cognome', last_name, 'email', email, 'telefono', phone
      ) order by position, id)
      from public.user_contacts where user_id = p_user_id
    ), '[]'::jsonb),
    'trips', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'nome', name, 'paese', country, 'citta', city,
        'lat', latitude, 'lon', longitude, 'partenza', departure_date,
        'ritorno', return_date, 'persone', people, 'descrizione', description,
        'colore', color, 'icona', icon, 'cover', cover, 'coverAuto', cover_auto,
        'foto', to_jsonb(photos),
        'budget', budget, 'valuta', currency, 'syncFinanza', sync_finance, 'note', note
      ) order by position, id)
      from public.user_trips where user_id = p_user_id
    ), '[]'::jsonb),
    'tripExpenses', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'tripId', trip_id, 'data', expense_date, 'categoria', category,
        'importo', amount, 'descrizione', description, 'metodo', payment_method,
        'conto', account_id, 'note', note, 'ricevuta', receipt
      ) order by position, id)
      from public.user_trip_expenses where user_id = p_user_id
    ), '[]'::jsonb),
    'wishlist', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'nome', name, 'paese', country, 'citta', city, 'lat', latitude,
        'lon', longitude, 'priorita', priority, 'costo', estimated_cost,
        'note', note, 'link', link, 'foto', photo
      ) order by position, id)
      from public.user_wishlist where user_id = p_user_id
    ), '[]'::jsonb),
    'jobs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'azienda', company, 'ruolo', role, 'ccnl', contract, 'livello', level,
        'assunzione', hire_date, 'fine', end_date, 'ral', annual_salary,
        'mensilita', installments, 'netto', monthly_net, 'lordo', monthly_gross,
        'tfrInAzienda', tfr_in_company, 'note', note
      ) order by position, id)
      from public.user_jobs where user_id = p_user_id and deleted_at is null
    ), '[]'::jsonb),
    'salaryEvents', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'jobId', job_id, 'data', event_date, 'tipo', type,
        'importo', amount, 'ralDopo', salary_after, 'note', note
      ) order by position, id)
      from public.user_salary_events where user_id = p_user_id
    ), '[]'::jsonb),
    'payslips', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'jobId', job_id, 'mese', month, 'ral', annual_salary,
        'lordo', gross, 'netto', net, 'bonus', bonus, 'straordinari', overtime,
        'rimborsi', reimbursements, 'premio', award, 'tredicesima', thirteenth_month,
        'quattordicesima', fourteenth_month, 'altre', other_income,
        'trattenute', deductions, 'tfr', tfr, 'auto', generated,
        'cedolino', cedolino_metadata, 'note', note
      ) order by position, id)
      from public.user_payslips where user_id = p_user_id
    ), '[]'::jsonb),
    'tfrEntries', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'mese', month, 'maturato', accrued, 'rivalutazione', revaluation,
        'anticipo', advance, 'liquidazione', liquidation, 'manuale', manual, 'note', note
      ) order by position, id)
      from public.user_tfr_entries where user_id = p_user_id
    ), '[]'::jsonb),
    'assets', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'nome', name, 'ticker', ticker, 'isin', isin, 'tipo', type,
        'mercato', market, 'valuta', currency, 'broker', broker, 'area', area,
        'settore', sector, 'note', note
      ) order by position, id)
      from public.user_assets where user_id = p_user_id
    ), '[]'::jsonb),
    'trades', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'assetId', asset_id, 'data', trade_date, 'tipo', type,
        'quantita', quantity, 'prezzo', price, 'commissioni', commissions, 'note', note
      ) order by position, id)
      from public.user_trades where user_id = p_user_id
    ), '[]'::jsonb),
    'quotes', coalesce((
      select jsonb_object_agg(quote.asset_id,
        jsonb_build_object(
          'prezzo', quote.price, 'varGiorno', quote.daily_change,
          'ts', quote.quoted_at, 'fonte', quote.source,
          'storico', coalesce((
            select jsonb_agg(jsonb_build_object('data', history.quote_date, 'prezzo', history.price)
              order by history.position)
            from public.user_quote_history as history
            where history.user_id = quote.user_id and history.asset_id = quote.asset_id
          ), '[]'::jsonb)
        )
      )
      from public.user_asset_quotes as quote where quote.user_id = p_user_id
    ), '{}'::jsonb),
    'portfolioSnapshots', coalesce((
      select jsonb_agg(jsonb_build_object(
        'mese', month, 'valore', value, 'note', note
      ) order by position, month)
      from public.user_portfolio_snapshots where user_id = p_user_id
    ), '[]'::jsonb),
    'settings', coalesce((
      select jsonb_object_agg(setting_key, value)
      from public.user_settings where user_id = p_user_id
    ), '{}'::jsonb),
    'trash', coalesce((
      select jsonb_agg(payload order by position, id)
      from public.user_deleted_records where user_id = p_user_id
    ), '[]'::jsonb)
  )
    into v_state;

  return v_state;
end;
$$;

create or replace function public.replace_user_typed_state(p_user_id uuid, p_state jsonb)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  set constraints
    user_transactions_account_fk,
    user_transactions_destination_account_fk,
    user_transactions_category_fk,
    user_recurring_payments_account_fk,
    user_recurring_payments_category_fk,
    user_credits_reimbursement_account_fk,
    user_credits_contact_fk,
    user_trip_expenses_trip_fk,
    user_trip_expenses_account_fk,
    user_salary_events_job_fk,
    user_payslips_job_fk,
    user_trades_asset_fk,
    user_asset_quotes_asset_fk,
    user_quote_history_asset_fk
  deferred;

  delete from public.user_trip_expenses where user_id = p_user_id;
  delete from public.user_trades where user_id = p_user_id;
  delete from public.user_asset_quotes where user_id = p_user_id;
  delete from public.user_quote_history where user_id = p_user_id;
  delete from public.user_transactions where user_id = p_user_id;
  delete from public.user_accounts where user_id = p_user_id and deleted_at is null;
  delete from public.user_account_types where user_id = p_user_id;
  delete from public.user_categories where user_id = p_user_id and deleted_at is null;
  delete from public.user_category_groups where user_id = p_user_id;
  delete from public.user_budgets where user_id = p_user_id;
  delete from public.user_goals where user_id = p_user_id;
  delete from public.user_recurring_payments where user_id = p_user_id;
  delete from public.user_credits where user_id = p_user_id;
  delete from public.user_contacts where user_id = p_user_id;
  delete from public.user_trips where user_id = p_user_id;
  delete from public.user_wishlist where user_id = p_user_id;
  delete from public.user_jobs where user_id = p_user_id and deleted_at is null;
  delete from public.user_salary_events where user_id = p_user_id;
  delete from public.user_payslips where user_id = p_user_id;
  delete from public.user_tfr_entries where user_id = p_user_id;
  delete from public.user_assets where user_id = p_user_id;
  delete from public.user_portfolio_snapshots where user_id = p_user_id;
  delete from public.user_settings where user_id = p_user_id;
  delete from public.user_deleted_records where user_id = p_user_id;

  insert into public.user_transactions (
    user_id, id, position, transaction_date, type, category_id, subcategory, amount,
    account_id, destination_account_id, method, note, tags, group_name, deleted_at,
    company, trip_expense_id, trip_id
  )
  select p_user_id, item.value ->> 'id', (item.ordinality - 1)::integer,
    nullif(item.value ->> 'data', '')::date, item.value ->> 'tipo',
    nullif(btrim(item.value ->> 'categoria'), ''), item.value ->> 'sottocategoria',
    nullif(item.value ->> 'importo', '')::numeric, nullif(btrim(item.value ->> 'conto'), ''),
    nullif(btrim(item.value ->> 'contoDest'), ''), item.value ->> 'metodo', item.value ->> 'note',
    case when jsonb_typeof(item.value -> 'tags') = 'array'
      then array(select jsonb_array_elements_text(item.value -> 'tags')) else '{}'::text[] end,
    item.value ->> 'gruppo', nullif(item.value ->> 'deletedAt', '')::timestamptz,
    item.value ->> 'compagnia', item.value ->> 'tripExpenseId', item.value ->> 'tripId'
  from jsonb_array_elements(coalesce(p_state -> 'transactions', '[]'::jsonb))
    with ordinality as item(value, ordinality);

  insert into public.user_accounts (
    user_id, id, position, name, type, icon, color, opening_balance, iban
  )
  select p_user_id, item.value ->> 'id', (item.ordinality - 1)::integer,
    item.value ->> 'nome', item.value ->> 'tipo', item.value ->> 'icona',
    item.value ->> 'colore', nullif(item.value ->> 'saldoIniziale', '')::numeric,
    item.value ->> 'iban'
  from jsonb_array_elements(coalesce(p_state -> 'accounts', '[]'::jsonb))
    with ordinality as item(value, ordinality)
  on conflict (user_id, id) do update
    set position = excluded.position,
        name = excluded.name,
        type = excluded.type,
        icon = excluded.icon,
        color = excluded.color,
        opening_balance = excluded.opening_balance,
        iban = excluded.iban,
        deleted_at = null;

  insert into public.user_account_types (user_id, type_name, position, icon)
  select p_user_id, item.value ->> 'tipo', (item.ordinality - 1)::integer,
    item.value ->> 'icona'
  from jsonb_array_elements(coalesce(p_state -> 'accountTypes', '[]'::jsonb))
    with ordinality as item(value, ordinality);

  insert into public.user_categories (
    user_id, id, position, name, group_name, icon, color, subcategories, sort_order
  )
  select p_user_id, item.value ->> 'id', (item.ordinality - 1)::integer,
    item.value ->> 'nome', item.value ->> 'gruppo', item.value ->> 'icona',
    item.value ->> 'colore',
    case when jsonb_typeof(item.value -> 'sottocategorie') = 'array'
      then array(select jsonb_array_elements_text(item.value -> 'sottocategorie')) else '{}'::text[] end,
    nullif(item.value ->> 'ordine', '')::numeric
  from jsonb_array_elements(coalesce(p_state -> 'categories', '[]'::jsonb))
    with ordinality as item(value, ordinality)
  on conflict (user_id, id) do update
    set position = excluded.position,
        name = excluded.name,
        group_name = excluded.group_name,
        icon = excluded.icon,
        color = excluded.color,
        subcategories = excluded.subcategories,
        sort_order = excluded.sort_order,
        deleted_at = null;

  insert into public.user_category_groups (user_id, group_name, position)
  select p_user_id, item.value #>> '{}', (item.ordinality - 1)::integer
  from jsonb_array_elements(coalesce(p_state -> 'groups', '[]'::jsonb))
    with ordinality as item(value, ordinality);

  insert into public.user_budgets (user_id, category_id, subcategory, has_subcategory, amount)
  select p_user_id,
    case when strpos(entry.key, '::') > 0
      then substring(entry.key from 1 for strpos(entry.key, '::') - 1)
      else entry.key
    end,
    case when strpos(entry.key, '::') > 0
      then substring(entry.key from strpos(entry.key, '::') + 2)
      else ''
    end,
    strpos(entry.key, '::') > 0,
    nullif(entry.value #>> '{}', '')::numeric
  from jsonb_each(coalesce(p_state -> 'budgets', '{}'::jsonb)) as entry(key, value);

  insert into public.user_goals (user_id, id, position, name, target, saved, color)
  select p_user_id, item.value ->> 'id', (item.ordinality - 1)::integer,
    item.value ->> 'nome', nullif(item.value ->> 'target', '')::numeric,
    nullif(item.value ->> 'salvato', '')::numeric, item.value ->> 'colore'
  from jsonb_array_elements(coalesce(p_state -> 'goals', '[]'::jsonb))
    with ordinality as item(value, ordinality);

  insert into public.user_recurring_payments (
    user_id, id, position, name, amount, frequency, next_date, category_id,
    account_id, active, installments_remaining, subcategory, company
  )
  select p_user_id, item.value ->> 'id', (item.ordinality - 1)::integer,
    item.value ->> 'nome', nullif(item.value ->> 'importo', '')::numeric,
    item.value ->> 'frequenza', nullif(item.value ->> 'prossimaData', '')::date,
    nullif(btrim(item.value ->> 'categoria'), ''), nullif(btrim(item.value ->> 'conto'), ''),
    nullif(item.value ->> 'attivo', '')::boolean,
    nullif(item.value ->> 'rateRimanenti', '')::numeric,
    item.value ->> 'sottocategoria', item.value ->> 'compagnia'
  from jsonb_array_elements(coalesce(p_state -> 'recurringPayments', '[]'::jsonb))
    with ordinality as item(value, ordinality);

  insert into public.user_credits (
    user_id, id, position, person, description, amount, received, due_date, note,
    transaction_id, email, reimbursement_account_id, contact_id
  )
  select p_user_id, item.value ->> 'id', (item.ordinality - 1)::integer,
    item.value ->> 'persona', item.value ->> 'descrizione',
    nullif(item.value ->> 'importo', '')::numeric,
    nullif(item.value ->> 'riscosso', '')::numeric,
    nullif(item.value ->> 'scadenza', '')::date, item.value ->> 'note',
    item.value ->> 'movimentoId', item.value ->> 'email',
    nullif(btrim(item.value ->> 'contoRimborso'), ''),
    nullif(btrim(item.value ->> 'contattoId'), '')
  from jsonb_array_elements(coalesce(p_state -> 'credits', '[]'::jsonb))
    with ordinality as item(value, ordinality);

  insert into public.user_credit_reminder_history (
    user_id, credit_id, entry_id, position, sent_at, provider, recipient, message_id, batch
  )
  select p_user_id, credit.value ->> 'id', history.value ->> 'id',
    (history.ordinality - 1)::integer,
    nullif(history.value ->> 'sentAt', '')::timestamptz,
    history.value ->> 'provider', history.value ->> 'recipient',
    history.value ->> 'messageId', coalesce(nullif(history.value ->> 'batch', '')::boolean, false)
  from jsonb_array_elements(coalesce(p_state -> 'credits', '[]'::jsonb))
    as credit(value)
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(credit.value -> 'remindersSent') = 'array'
      then credit.value -> 'remindersSent' else '[]'::jsonb end
  ) with ordinality as history(value, ordinality)
  where true
  on conflict (user_id, credit_id, entry_id) do nothing;

  with source_events as (
    select log.user_id, log.credit_id, log.id::text as entry_id,
      coalesce(log.sent_at, log.created_at) as sent_at, log.provider,
      log.recipient, log.message_id, false as batch
    from public.reminder_logs as log
    where log.user_id = p_user_id and log.status = 'sent'
    union all
    select batch.user_id, requested.credit_id, batch.id::text,
      coalesce(batch.sent_at, batch.created_at), batch.provider,
      batch.recipient, batch.message_id, true
    from public.debt_reminder_batches as batch
    cross join lateral unnest(batch.credit_ids) as requested(credit_id)
    where batch.user_id = p_user_id and batch.status = 'sent'
  ),
  ranked_events as (
    select source_events.*,
      coalesce((
        select max(history.position) + 1
        from public.user_credit_reminder_history as history
        where history.user_id = source_events.user_id
          and history.credit_id = source_events.credit_id
      ), 0) + row_number() over (
        partition by source_events.credit_id
        order by source_events.sent_at desc, source_events.entry_id
      )::integer - 1 as position
    from source_events
  )
  insert into public.user_credit_reminder_history (
    user_id, credit_id, entry_id, position, sent_at, provider, recipient, message_id, batch
  )
  select user_id, credit_id, entry_id, position, sent_at, provider, recipient, message_id, batch
  from ranked_events
  where true
  on conflict (user_id, credit_id, entry_id) do nothing;

  insert into public.user_contacts (user_id, id, position, first_name, last_name, email, phone)
  select p_user_id, item.value ->> 'id', (item.ordinality - 1)::integer,
    item.value ->> 'nome', item.value ->> 'cognome', item.value ->> 'email',
    item.value ->> 'telefono'
  from jsonb_array_elements(coalesce(p_state -> 'contacts', '[]'::jsonb))
    with ordinality as item(value, ordinality)
  where true;

  insert into public.user_trips (
    user_id, id, position, name, country, city, latitude, longitude, departure_date,
    return_date, people, description, color, icon, cover, cover_auto, photos, budget,
    currency, sync_finance, note
  )
  select p_user_id, item.value ->> 'id', (item.ordinality - 1)::integer,
    item.value ->> 'nome', item.value ->> 'paese', item.value ->> 'citta',
    nullif(item.value ->> 'lat', '')::numeric, nullif(item.value ->> 'lon', '')::numeric,
    nullif(item.value ->> 'partenza', '')::date, nullif(item.value ->> 'ritorno', '')::date,
    nullif(item.value ->> 'persone', '')::numeric, item.value ->> 'descrizione',
    item.value ->> 'colore', item.value ->> 'icona', item.value ->> 'cover',
    nullif(item.value ->> 'coverAuto', '')::boolean,
    case when jsonb_typeof(item.value -> 'foto') = 'array'
      then array(select jsonb_array_elements_text(item.value -> 'foto')) else '{}'::text[] end,
    nullif(item.value ->> 'budget', '')::numeric, item.value ->> 'valuta',
    nullif(item.value ->> 'syncFinanza', '')::boolean, item.value ->> 'note'
  from jsonb_array_elements(coalesce(p_state -> 'trips', '[]'::jsonb))
    with ordinality as item(value, ordinality)
  where true;

  insert into public.user_trip_expenses (
    user_id, id, trip_id, position, expense_date, category, amount, description,
    payment_method, account_id, note, receipt
  )
  select p_user_id, item.value ->> 'id', item.value ->> 'tripId',
    (item.ordinality - 1)::integer, nullif(item.value ->> 'data', '')::date,
    item.value ->> 'categoria', nullif(item.value ->> 'importo', '')::numeric,
    item.value ->> 'descrizione', item.value ->> 'metodo', nullif(btrim(item.value ->> 'conto'), ''),
    item.value ->> 'note', item.value ->> 'ricevuta'
  from jsonb_array_elements(coalesce(p_state -> 'tripExpenses', '[]'::jsonb))
    with ordinality as item(value, ordinality);

  insert into public.user_wishlist (
    user_id, id, position, name, country, city, latitude, longitude, priority,
    estimated_cost, note, link, photo
  )
  select p_user_id, item.value ->> 'id', (item.ordinality - 1)::integer,
    item.value ->> 'nome', item.value ->> 'paese', item.value ->> 'citta',
    nullif(item.value ->> 'lat', '')::numeric, nullif(item.value ->> 'lon', '')::numeric,
    item.value ->> 'priorita', nullif(item.value ->> 'costo', '')::numeric,
    item.value ->> 'note', item.value ->> 'link', item.value ->> 'foto'
  from jsonb_array_elements(coalesce(p_state -> 'wishlist', '[]'::jsonb))
    with ordinality as item(value, ordinality);

  insert into public.user_jobs (
    user_id, id, position, company, role, contract, level, hire_date, end_date,
    annual_salary, installments, monthly_net, monthly_gross, tfr_in_company, note
  )
  select p_user_id, item.value ->> 'id', (item.ordinality - 1)::integer,
    item.value ->> 'azienda', item.value ->> 'ruolo', item.value ->> 'ccnl',
    item.value ->> 'livello', nullif(item.value ->> 'assunzione', '')::date,
    nullif(item.value ->> 'fine', '')::date,
    nullif(item.value ->> 'ral', '')::numeric,
    nullif(item.value ->> 'mensilita', '')::numeric,
    nullif(item.value ->> 'netto', '')::numeric,
    nullif(item.value ->> 'lordo', '')::numeric,
    nullif(item.value ->> 'tfrInAzienda', '')::boolean, item.value ->> 'note'
  from jsonb_array_elements(coalesce(p_state -> 'jobs', '[]'::jsonb))
    with ordinality as item(value, ordinality)
  where true
  on conflict (user_id, id) do update
    set position = excluded.position,
        company = excluded.company,
        role = excluded.role,
        contract = excluded.contract,
        level = excluded.level,
        hire_date = excluded.hire_date,
        end_date = excluded.end_date,
        annual_salary = excluded.annual_salary,
        installments = excluded.installments,
        monthly_net = excluded.monthly_net,
        monthly_gross = excluded.monthly_gross,
        tfr_in_company = excluded.tfr_in_company,
        note = excluded.note,
        deleted_at = null;

  insert into public.user_salary_events (
    user_id, id, position, job_id, event_date, type, amount, salary_after, note
  )
  select p_user_id,   item.value ->> 'id', (item.ordinality - 1)::integer,
  nullif(btrim(item.value ->> 'jobId'), ''), nullif(item.value ->> 'data', '')::date,
    item.value ->> 'tipo', nullif(item.value ->> 'importo', '')::numeric,
    nullif(item.value ->> 'ralDopo', '')::numeric, item.value ->> 'note'
  from jsonb_array_elements(coalesce(p_state -> 'salaryEvents', '[]'::jsonb))
    with ordinality as item(value, ordinality);

  insert into public.user_payslips (
    user_id, id, position, job_id, month, annual_salary, gross, net, bonus, overtime,
    reimbursements, award, thirteenth_month, fourteenth_month, other_income, deductions,
    tfr, generated, cedolino_metadata, note
  )
  select p_user_id, item.value ->> 'id', (item.ordinality - 1)::integer,
    nullif(btrim(item.value ->> 'jobId'), ''), item.value ->> 'mese',
    nullif(item.value ->> 'ral', '')::numeric,
    nullif(item.value ->> 'lordo', '')::numeric,
    nullif(item.value ->> 'netto', '')::numeric,
    nullif(item.value ->> 'bonus', '')::numeric,
    nullif(item.value ->> 'straordinari', '')::numeric,
    nullif(item.value ->> 'rimborsi', '')::numeric,
    nullif(item.value ->> 'premio', '')::numeric,
    nullif(item.value ->> 'tredicesima', '')::numeric,
    nullif(item.value ->> 'quattordicesima', '')::numeric,
    nullif(item.value ->> 'altre', '')::numeric,
    nullif(item.value ->> 'trattenute', '')::numeric,
    nullif(item.value ->> 'tfr', '')::numeric,
    nullif(item.value ->> 'auto', '')::boolean,
    case when jsonb_typeof(item.value -> 'cedolino') = 'object' then item.value -> 'cedolino' else null end,
    item.value ->> 'note'
  from jsonb_array_elements(coalesce(p_state -> 'payslips', '[]'::jsonb))
    with ordinality as item(value, ordinality);

  insert into public.user_tfr_entries (
    user_id, id, position, month, accrued, revaluation, advance, liquidation, manual, note
  )
  select p_user_id, item.value ->> 'id', (item.ordinality - 1)::integer,
    item.value ->> 'mese', nullif(item.value ->> 'maturato', '')::numeric,
    nullif(item.value ->> 'rivalutazione', '')::numeric,
    nullif(item.value ->> 'anticipo', '')::numeric,
    nullif(item.value ->> 'liquidazione', '')::numeric,
    nullif(item.value ->> 'manuale', '')::boolean, item.value ->> 'note'
  from jsonb_array_elements(coalesce(p_state -> 'tfrEntries', '[]'::jsonb))
    with ordinality as item(value, ordinality);

  insert into public.user_assets (
    user_id, id, position, name, ticker, isin, type, market, currency, broker, area, sector, note
  )
  select p_user_id, item.value ->> 'id', (item.ordinality - 1)::integer,
    item.value ->> 'nome', item.value ->> 'ticker', item.value ->> 'isin',
    item.value ->> 'tipo', item.value ->> 'mercato', item.value ->> 'valuta',
    item.value ->> 'broker', item.value ->> 'area', item.value ->> 'settore',
    item.value ->> 'note'
  from jsonb_array_elements(coalesce(p_state -> 'assets', '[]'::jsonb))
    with ordinality as item(value, ordinality);

  insert into public.user_trades (
    user_id, id, asset_id, position, trade_date, type, quantity, price, commissions, note
  )
  select p_user_id, item.value ->> 'id', item.value ->> 'assetId',
    (item.ordinality - 1)::integer, nullif(item.value ->> 'data', '')::date,
    item.value ->> 'tipo', nullif(item.value ->> 'quantita', '')::numeric,
    nullif(item.value ->> 'prezzo', '')::numeric,
    nullif(item.value ->> 'commissioni', '')::numeric, item.value ->> 'note'
  from jsonb_array_elements(coalesce(p_state -> 'trades', '[]'::jsonb))
    with ordinality as item(value, ordinality);

  insert into public.user_asset_quotes (user_id, asset_id, price, daily_change, quoted_at, source)
  select p_user_id, quote.key,
    nullif(quote.value ->> 'prezzo', '')::numeric,
    nullif(quote.value ->> 'varGiorno', '')::numeric,
    nullif(quote.value ->> 'ts', '')::timestamptz,
    quote.value ->> 'fonte'
  from jsonb_each(coalesce(p_state -> 'quotes', '{}'::jsonb)) as quote(key, value);

  insert into public.user_quote_history (user_id, asset_id, position, quote_date, price)
  select p_user_id, quote.key, (history.ordinality - 1)::integer,
    nullif(history.value ->> 'data', '')::date,
    nullif(history.value ->> 'prezzo', '')::numeric
  from jsonb_each(coalesce(p_state -> 'quotes', '{}'::jsonb)) as quote(key, value)
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(quote.value -> 'storico') = 'array'
      then quote.value -> 'storico' else '[]'::jsonb end
  ) with ordinality as history(value, ordinality);

  insert into public.user_portfolio_snapshots (user_id, month, position, value, note)
  select p_user_id, item.value ->> 'mese', (item.ordinality - 1)::integer,
    nullif(item.value ->> 'valore', '')::numeric, item.value ->> 'note'
  from jsonb_array_elements(coalesce(p_state -> 'portfolioSnapshots', '[]'::jsonb))
    with ordinality as item(value, ordinality);

  insert into public.user_settings (user_id, setting_key, value)
  select p_user_id, entry.key, entry.value
  from jsonb_each(coalesce(p_state -> 'settings', '{}'::jsonb)) as entry(key, value);

  insert into public.user_deleted_records (
    user_id, id, position, entity_type, original_id, deleted_at, payload
  )
  select p_user_id, item.value ->> 'id', (item.ordinality - 1)::integer,
    coalesce(item.value ->> 'type', item.value ->> 'entityType'),
    coalesce(item.value ->> 'originalId', item.value ->> 'recordId'),
    nullif(coalesce(item.value ->> 'deletedAt', item.value ->> 'deleted_at'), '')::timestamptz,
    item.value
  from jsonb_array_elements(coalesce(p_state -> 'trash', '[]'::jsonb))
    with ordinality as item(value, ordinality);

  set constraints
    user_transactions_account_fk,
    user_transactions_destination_account_fk,
    user_transactions_category_fk,
    user_recurring_payments_account_fk,
    user_recurring_payments_category_fk,
    user_credits_reimbursement_account_fk,
    user_credits_contact_fk,
    user_trip_expenses_trip_fk,
    user_trip_expenses_account_fk,
    user_salary_events_job_fk,
    user_payslips_job_fk,
    user_trades_asset_fk,
    user_asset_quotes_asset_fk,
    user_quote_history_asset_fk
  immediate;
end;
$$;

create or replace function public.project_user_typed_state(p_user_id uuid, p_data jsonb)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if to_regclass('public.user_app_state') is null then
    return;
  end if;
  perform set_config('app.typed_state_projection', 'on', true);
  insert into public.user_app_state as current_state (user_id, data, updated_at)
  values (p_user_id, p_data, now())
  on conflict (user_id) do update
    set data = excluded.data,
        updated_at = excluded.updated_at;
  perform set_config('app.typed_state_projection', 'off', true);
end;
$$;

create or replace function public.guard_typed_legacy_write()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_user_id uuid;
begin
  if current_setting('app.typed_state_projection', true) = 'on' then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;

  if tg_op = 'DELETE' then
    v_user_id := old.user_id;
  else
    v_user_id := new.user_id;
  end if;
  if exists (
    select 1
    from public.user_typed_migration_state
    where user_id = v_user_id and status = 'ready'
  ) then
    raise exception using errcode = '55000', message = 'CLIENT_UPDATE_REQUIRED';
  end if;
  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'user_app_state_typed_write_guard'
      and tgrelid = 'public.user_app_state'::regclass
      and not tgisinternal
  ) then
    execute 'create trigger user_app_state_typed_write_guard before insert or update or delete on public.user_app_state for each row execute function public.guard_typed_legacy_write()';
  end if;
  if not exists (
    select 1 from pg_trigger
    where tgname = 'user_app_records_typed_write_guard'
      and tgrelid = 'public.user_app_records'::regclass
      and not tgisinternal
  ) then
    execute 'create trigger user_app_records_typed_write_guard before insert or update or delete on public.user_app_records for each row execute function public.guard_typed_legacy_write()';
  end if;
end;
$$;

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
  v_has_records boolean := false;
begin
  if p_user_id is null then
    raise exception using errcode = '42501', message = 'AUTHENTICATION_REQUIRED';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));
  perform 1
  from public.user_app_migration_state
  where user_id = p_user_id
  for update;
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

  select exists (
    select 1 from public.user_app_records where user_id = p_user_id
  ) into v_has_records;
  if v_has_records then
    v_source := public.read_user_app_state_internal(p_user_id);
    v_has_source := true;
  elsif v_legacy_data is not null then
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

create or replace function public.load_user_typed_state()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_user_id uuid := auth.uid();
  v_result jsonb;
  v_status public.user_typed_migration_state%rowtype;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'AUTHENTICATION_REQUIRED';
  end if;

  v_result := public.ensure_user_typed_state(v_user_id);
  if v_result ->> 'status' <> 'ready' then
    return jsonb_build_object(
      'ok', false,
      'code', 'MIGRATION_REVIEW_REQUIRED',
      'issues', v_result -> 'issues'
    );
  end if;

  select *
    into v_status
  from public.user_typed_migration_state
  where user_id = v_user_id;

  return jsonb_build_object(
    'ok', true,
    'revision', v_status.revision,
    'state', public.read_user_typed_state_internal(v_user_id)
  );
end;
$$;

create or replace function public.apply_user_typed_changes(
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
  v_result jsonb;
  v_status public.user_typed_migration_state%rowtype;
  v_state jsonb;
  v_collection text;
  v_changes jsonb;
  v_item jsonb;
  v_item_key text;
  v_seen_keys text[];
  v_existing jsonb;
  v_next_collection jsonb;
  v_key text;
  v_found boolean;
  v_updated_at timestamptz := now();
  v_issue_list jsonb;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'AUTHENTICATION_REQUIRED';
  end if;
  if coalesce(jsonb_typeof(p_upserts), '') <> 'object'
    or coalesce(jsonb_typeof(p_deletes), '') <> 'object'
    or p_expected_revision is null
  then
    raise exception using errcode = '22023', message = 'INVALID_APP_CHANGES';
  end if;

  v_result := public.ensure_user_typed_state(v_user_id);
  if v_result ->> 'status' <> 'ready' then
    return jsonb_build_object(
      'ok', false,
      'code', 'MIGRATION_REVIEW_REQUIRED',
      'issues', v_result -> 'issues'
    );
  end if;

  if to_regclass('public.user_app_state') is not null then
    perform 1
    from public.user_app_state
    where user_id = v_user_id
    for update;
  end if;
  select *
    into v_status
  from public.user_typed_migration_state
  where user_id = v_user_id
  for update;

  if p_expected_revision is distinct from v_status.revision then
    return jsonb_build_object(
      'ok', false,
      'code', 'SYNC_CONFLICT',
      'revision', v_status.revision,
      'state', public.read_user_typed_state_internal(v_user_id)
    );
  end if;

  v_state := public.read_user_typed_state_internal(v_user_id);
  foreach v_collection in array array[
    'transactions', 'accounts', 'accountTypes', 'categories', 'budgets',
    'goals', 'recurringPayments', 'credits', 'groups', 'trips',
    'tripExpenses', 'wishlist', 'jobs', 'salaryEvents', 'payslips',
    'tfrEntries', 'assets', 'trades', 'portfolioSnapshots', 'quotes',
    'contacts', 'trash', 'settings'
  ]
  loop
    if p_upserts ? v_collection then
      v_changes := p_upserts -> v_collection;
      if v_collection = any(array['budgets', 'quotes', 'settings']) then
        if coalesce(jsonb_typeof(v_changes), '') <> 'object' then
          raise exception using errcode = '22023', message = 'INVALID_APP_CHANGES';
        end if;
        v_state := jsonb_set(
          v_state,
          array[v_collection],
          (coalesce(v_state -> v_collection, '{}'::jsonb) || v_changes),
          true
        );
      else
        if coalesce(jsonb_typeof(v_changes), '') <> 'array' then
          raise exception using errcode = '22023', message = 'INVALID_APP_CHANGES';
        end if;
        v_existing := coalesce(v_state -> v_collection, '[]'::jsonb);
        v_seen_keys := array[]::text[];
        for v_item in select entry.value from jsonb_array_elements(v_changes) as entry(value)
        loop
          if v_collection = 'groups' then
            v_item_key := v_item #>> '{}';
            if jsonb_typeof(v_item) <> 'string' then
              raise exception using errcode = '22023', message = 'INVALID_APP_RECORD';
            end if;
          else
            if jsonb_typeof(v_item) <> 'object' then
              raise exception using errcode = '22023', message = 'INVALID_APP_RECORD';
            end if;
            v_item_key := case
              when v_collection = 'accountTypes' then v_item ->> 'tipo'
              when v_collection = 'portfolioSnapshots' then v_item ->> 'mese'
              else v_item ->> 'id'
            end;
          end if;
          if nullif(btrim(v_item_key), '') is null or v_item_key = any(v_seen_keys) then
            raise exception using errcode = '23505', message = 'DUPLICATE_OR_MALFORMED_ID';
          end if;
          v_seen_keys := array_append(v_seen_keys, v_item_key);

          select exists (
            select 1
            from jsonb_array_elements(v_existing) as existing_item(value)
            where case
              when v_collection = 'groups' then existing_item.value #>> '{}'
              when v_collection = 'accountTypes' then existing_item.value ->> 'tipo'
              when v_collection = 'portfolioSnapshots' then existing_item.value ->> 'mese'
              else existing_item.value ->> 'id'
            end = v_item_key
          ) into v_found;

          if v_found then
            select coalesce(jsonb_agg(
              case
                when (case
                  when v_collection = 'groups' then existing_item.value #>> '{}'
                  when v_collection = 'accountTypes' then existing_item.value ->> 'tipo'
                  when v_collection = 'portfolioSnapshots' then existing_item.value ->> 'mese'
                  else existing_item.value ->> 'id'
                  end) = v_item_key then v_item
                  else existing_item.value
              end order by existing_item.ordinality
            ), '[]'::jsonb)
              into v_next_collection
            from jsonb_array_elements(v_existing) with ordinality as existing_item(value, ordinality);
            v_existing := v_next_collection;
          else
            v_existing := v_existing || jsonb_build_array(v_item);
          end if;
        end loop;
        v_state := jsonb_set(v_state, array[v_collection], v_existing, true);
      end if;
    end if;

    if p_deletes ? v_collection then
      v_changes := p_deletes -> v_collection;
      if coalesce(jsonb_typeof(v_changes), '') <> 'array' then
        raise exception using errcode = '22023', message = 'INVALID_APP_CHANGES';
      end if;
      if v_collection = any(array['budgets', 'quotes', 'settings']) then
        for v_item in select entry.value from jsonb_array_elements(v_changes) as entry(value)
        loop
          v_key := v_item #>> '{}';
          if nullif(btrim(v_key), '') is null then
            raise exception using errcode = '22023', message = 'INVALID_APP_CHANGES';
          end if;
          v_state := jsonb_set(
            v_state,
            array[v_collection],
            coalesce(v_state -> v_collection, '{}'::jsonb) - v_key,
            true
          );
        end loop;
      else
        v_existing := coalesce(v_state -> v_collection, '[]'::jsonb);
        for v_item in select entry.value from jsonb_array_elements(v_changes) as entry(value)
        loop
          v_key := v_item #>> '{}';
          if nullif(btrim(v_key), '') is null then
            raise exception using errcode = '22023', message = 'INVALID_APP_CHANGES';
          end if;
          select coalesce(jsonb_agg(existing_item.value order by existing_item.ordinality), '[]'::jsonb)
            into v_next_collection
          from jsonb_array_elements(v_existing) with ordinality as existing_item(value, ordinality)
          where case
            when v_collection = 'groups' then existing_item.value #>> '{}'
            when v_collection = 'accountTypes' then existing_item.value ->> 'tipo'
            when v_collection = 'portfolioSnapshots' then existing_item.value ->> 'mese'
            else existing_item.value ->> 'id'
          end <> v_key;
          v_existing := v_next_collection;
        end loop;
        v_state := jsonb_set(v_state, array[v_collection], v_existing, true);
      end if;
    end if;
  end loop;

  for v_collection in
    select change.key
    from jsonb_object_keys(p_upserts || p_deletes) as change(key)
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
  end loop;

  if p_deletes ? 'accounts' then
    for v_item in select entry.value from jsonb_array_elements(p_deletes -> 'accounts') as entry(value)
    loop
      v_key := v_item #>> '{}';
      update public.user_accounts
      set deleted_at = coalesce(deleted_at, now())
      where user_id = v_user_id and id = v_key and deleted_at is null;
    end loop;
  end if;

  if p_deletes ? 'categories' then
    for v_item in select entry.value from jsonb_array_elements(p_deletes -> 'categories') as entry(value)
    loop
      v_key := v_item #>> '{}';
      update public.user_categories
      set deleted_at = coalesce(deleted_at, now())
      where user_id = v_user_id and id = v_key and deleted_at is null;
      v_state := jsonb_set(
        v_state,
        '{budgets}',
        coalesce(v_state -> 'budgets', '{}'::jsonb) - v_key,
        true
      );
    end loop;
  end if;

  if p_deletes ? 'jobs' then
    for v_item in select entry.value from jsonb_array_elements(p_deletes -> 'jobs') as entry(value)
    loop
      v_key := v_item #>> '{}';
      update public.user_jobs
      set deleted_at = coalesce(deleted_at, now())
      where user_id = v_user_id and id = v_key and deleted_at is null;
    end loop;
  end if;

  if p_deletes ? 'trips' then
    for v_item in select entry.value from jsonb_array_elements(p_deletes -> 'trips') as entry(value)
    loop
      v_key := v_item #>> '{}';
      select coalesce(jsonb_agg(expense.value order by expense.ordinality), '[]'::jsonb)
        into v_next_collection
      from jsonb_array_elements(coalesce(v_state -> 'tripExpenses', '[]'::jsonb))
        with ordinality as expense(value, ordinality)
      where expense.value ->> 'tripId' is distinct from v_key;
      v_state := jsonb_set(v_state, '{tripExpenses}', v_next_collection, true);
    end loop;
  end if;

  if p_deletes ? 'assets' then
    for v_item in select entry.value from jsonb_array_elements(p_deletes -> 'assets') as entry(value)
    loop
      v_key := v_item #>> '{}';
      select coalesce(jsonb_agg(trade.value order by trade.ordinality), '[]'::jsonb)
        into v_next_collection
      from jsonb_array_elements(coalesce(v_state -> 'trades', '[]'::jsonb))
        with ordinality as trade(value, ordinality)
      where trade.value ->> 'assetId' is distinct from v_key;
      v_state := jsonb_set(v_state, '{trades}', v_next_collection, true);
      v_state := jsonb_set(
        v_state,
        '{quotes}',
        coalesce(v_state -> 'quotes', '{}'::jsonb) - v_key,
        true
      );
    end loop;
  end if;

  if p_deletes ? 'contacts' then
    for v_item in select entry.value from jsonb_array_elements(p_deletes -> 'contacts') as entry(value)
    loop
      v_key := v_item #>> '{}';
      select coalesce(jsonb_agg(
        case when credit.value ->> 'contattoId' = v_key
          then jsonb_set(credit.value, '{contattoId}', 'null'::jsonb, true)
          else credit.value
        end order by credit.ordinality
      ), '[]'::jsonb)
        into v_next_collection
      from jsonb_array_elements(coalesce(v_state -> 'credits', '[]'::jsonb))
        with ordinality as credit(value, ordinality);
      v_state := jsonb_set(v_state, '{credits}', v_next_collection, true);
    end loop;
  end if;

  v_issue_list := public.validate_user_typed_source(v_state, v_user_id);
  if jsonb_array_length(v_issue_list) > 0 then
    raise exception using errcode = '22023', message = 'INVALID_APP_CHANGES';
  end if;

  perform public.replace_user_typed_state(v_user_id, v_state);
  update public.user_typed_migration_state
  set app_metadata = v_state - array[
        'transactions', 'accounts', 'accountTypes', 'categories', 'budgets',
        'goals', 'recurringPayments', 'credits', 'groups', 'trips',
        'tripExpenses', 'wishlist', 'jobs', 'salaryEvents', 'payslips',
        'tfrEntries', 'assets', 'trades', 'portfolioSnapshots', 'quotes',
        'contacts', 'trash', 'settings'
      ],
      revision = revision + 1,
      updated_at = v_updated_at
  where user_id = v_user_id;

  v_state := public.read_user_typed_state_internal(v_user_id);
  perform public.project_user_typed_state(v_user_id, v_state);

  return jsonb_build_object(
    'ok', true,
    'revision', v_status.revision + 1,
    'updatedAt', v_updated_at
  );
end;
$$;

create or replace function public.mirror_user_typed_reminder_history()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_status text;
  v_credit jsonb;
  v_history jsonb;
  v_entry jsonb;
  v_credit_id text;
  v_entry_id text;
  v_position integer;
  v_sent_at timestamptz;
  v_batch boolean;
  v_changed boolean := false;
  v_rows integer;
begin
  if current_setting('app.typed_state_projection', true) = 'on' then
    return new;
  end if;

  select status
    into v_status
  from public.user_typed_migration_state
  where user_id = new.user_id;
  if v_status is distinct from 'ready'
    or coalesce(jsonb_typeof(new.data -> 'credits'), '') <> 'array'
  then
    return new;
  end if;

  for v_credit in
    select item.value from jsonb_array_elements(new.data -> 'credits') as item(value)
  loop
    v_credit_id := v_credit ->> 'id';
    v_history := v_credit -> 'remindersSent';
    if nullif(btrim(v_credit_id), '') is null
      or coalesce(jsonb_typeof(v_history), '') <> 'array'
    then
      continue;
    end if;

    v_position := 0;
    for v_entry in
      select item.value from jsonb_array_elements(v_history) as item(value)
    loop
      v_entry_id := nullif(btrim(v_entry ->> 'id'), '');
      if v_entry_id is null then
        v_position := v_position + 1;
        continue;
      end if;
      begin
        v_sent_at := nullif(v_entry ->> 'sentAt', '')::timestamptz;
        v_batch := coalesce(nullif(v_entry ->> 'batch', '')::boolean, false);
      exception
        when data_exception then
          v_position := v_position + 1;
          continue;
      end;

      insert into public.user_credit_reminder_history (
        user_id, credit_id, entry_id, position, sent_at, provider, recipient, message_id, batch
      )
      values (
        new.user_id, v_credit_id, v_entry_id, v_position, v_sent_at,
        v_entry ->> 'provider', v_entry ->> 'recipient', v_entry ->> 'messageId', v_batch
      )
      on conflict (user_id, credit_id, entry_id) do update
        set position = excluded.position,
            sent_at = excluded.sent_at,
            provider = excluded.provider,
            recipient = excluded.recipient,
            message_id = excluded.message_id,
            batch = excluded.batch
        where public.user_credit_reminder_history.position is distinct from excluded.position
           or public.user_credit_reminder_history.sent_at is distinct from excluded.sent_at
           or public.user_credit_reminder_history.provider is distinct from excluded.provider
           or public.user_credit_reminder_history.recipient is distinct from excluded.recipient
           or public.user_credit_reminder_history.message_id is distinct from excluded.message_id
           or public.user_credit_reminder_history.batch is distinct from excluded.batch;
      get diagnostics v_rows = row_count;
      v_changed := v_changed or v_rows > 0;
      v_position := v_position + 1;
    end loop;
  end loop;

  if v_changed then
    update public.user_typed_migration_state
    set revision = revision + 1, updated_at = now()
    where user_id = new.user_id and status = 'ready';
  end if;
  return new;
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'user_app_state_mirror_typed_reminders'
      and tgrelid = 'public.user_app_state'::regclass
      and not tgisinternal
  ) then
    execute 'create trigger user_app_state_mirror_typed_reminders after update of data on public.user_app_state for each row execute function public.mirror_user_typed_reminder_history()';
  end if;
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
    from public.user_app_migration_state
    where user_id = v_user_id
  ) or exists (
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

revoke all on function public.validate_user_typed_source(jsonb, uuid) from public, anon, authenticated;
revoke all on function public.read_user_typed_state_internal(uuid) from public, anon, authenticated;
revoke all on function public.replace_user_typed_state(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.project_user_typed_state(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.guard_typed_legacy_write() from public, anon, authenticated;
revoke all on function public.ensure_user_typed_state(uuid) from public, anon, authenticated;
revoke all on function public.mirror_user_typed_reminder_history() from public, anon, authenticated;
revoke all on function public.load_user_typed_state() from public, anon, authenticated;
revoke all on function public.apply_user_typed_changes(jsonb, jsonb, bigint) from public, anon, authenticated;
revoke all on function public.save_user_app_state(jsonb) from public, anon;
grant execute on function public.load_user_typed_state() to authenticated;
grant execute on function public.apply_user_typed_changes(jsonb, jsonb, bigint) to authenticated;
grant execute on function public.save_user_app_state(jsonb) to authenticated;

create or replace function public.append_user_typed_reminder_history(
  p_user_id uuid,
  p_credit_id text,
  p_entry_id text,
  p_sent_at timestamptz,
  p_provider text,
  p_recipient text,
  p_message_id text,
  p_batch boolean
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_status text;
  v_position integer;
  v_rows integer;
  v_inserted boolean := false;
begin
  select status
    into v_status
  from public.user_typed_migration_state
  where user_id = p_user_id
  for update;
  if v_status is distinct from 'ready' then
    return;
  end if;

  select coalesce(max(position) + 1, 0)
    into v_position
  from public.user_credit_reminder_history
  where user_id = p_user_id and credit_id = p_credit_id;

  insert into public.user_credit_reminder_history (
    user_id, credit_id, entry_id, position, sent_at, provider, recipient, message_id, batch
  )
  values (
    p_user_id, p_credit_id, p_entry_id, v_position, p_sent_at,
    p_provider, p_recipient, p_message_id, coalesce(p_batch, false)
  )
  on conflict (user_id, credit_id, entry_id) do nothing;
  get diagnostics v_rows = row_count;
  v_inserted := v_rows > 0;

  if to_regclass('public.user_app_state') is not null then
    perform set_config('app.typed_state_projection', 'on', true);
    update public.user_app_state as legacy
    set data = jsonb_set(
      legacy.data,
      '{credits}',
      (
        select coalesce(jsonb_agg(
          case
            when credit.value ->> 'id' = p_credit_id
              and not exists (
                select 1
                from jsonb_array_elements(
                  case when coalesce(jsonb_typeof(credit.value -> 'remindersSent'), '') = 'array'
                    then credit.value -> 'remindersSent' else '[]'::jsonb end
                ) as existing(value)
                where existing.value ->> 'id' = p_entry_id
              )
            then jsonb_set(
              credit.value,
              '{remindersSent}',
              (case
                when coalesce(jsonb_typeof(credit.value -> 'remindersSent'), '') = 'array'
                  then credit.value -> 'remindersSent'
                else '[]'::jsonb
              end) || jsonb_build_array(jsonb_build_object(
                'id', p_entry_id, 'sentAt', p_sent_at, 'provider', p_provider,
                'recipient', p_recipient, 'messageId', p_message_id, 'batch', coalesce(p_batch, false)
              )),
              true
            )
            else credit.value
          end order by credit.position
        ), '[]'::jsonb)
        from jsonb_array_elements(
          case when coalesce(jsonb_typeof(legacy.data -> 'credits'), '') = 'array'
            then legacy.data -> 'credits' else '[]'::jsonb end
        ) with ordinality as credit(value, position)
      ),
      true
    ),
    updated_at = now()
    where legacy.user_id = p_user_id
      and coalesce(jsonb_typeof(legacy.data -> 'credits'), '') = 'array'
      and exists (
        select 1
        from jsonb_array_elements(legacy.data -> 'credits') as credit(value)
        where credit.value ->> 'id' = p_credit_id
      );
    perform set_config('app.typed_state_projection', 'off', true);
  end if;

  if v_inserted then
    update public.user_typed_migration_state
    set revision = revision + 1, updated_at = now()
    where user_id = p_user_id and status = 'ready';
  end if;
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
  v_typed boolean := false;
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

  select exists (
    select 1 from public.user_typed_migration_state
    where user_id = p_user_id and status = 'ready'
  ) into v_typed;
  if v_typed then
    if to_regclass('public.user_app_state') is not null then
      perform 1 from public.user_app_state where user_id = p_user_id for update;
    end if;
    perform 1
    from public.user_typed_migration_state
    where user_id = p_user_id and status = 'ready'
    for update;
    v_data := public.read_user_typed_state_internal(p_user_id);
  else
    select state.data
      into v_data
    from public.user_app_state as state
    where state.user_id = p_user_id
    for update;
    if not found then
      return jsonb_build_object('ok', false, 'code', 'USER_STATE_NOT_FOUND');
    end if;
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
    select account.value into v_account
    from jsonb_array_elements(v_data -> 'accounts') with ordinality as account(value, position)
    where account.value ->> 'id' = v_credit ->> 'contoRimborso'
      and nullif(btrim(account.value ->> 'iban'), '') is not null
    order by account.position
    limit 1;
    if v_account is null then
      select account.value into v_account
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
    user_id, credit_id, source, status, idempotency_key, recipient
  )
  values (p_user_id, p_credit_id, p_source, 'pending', p_idempotency_key, v_email)
  on conflict (user_id, idempotency_key) do nothing
  returning id into v_log_id;

  if v_log_id is null then
    select * into v_existing_log
    from public.reminder_logs
    where user_id = p_user_id and idempotency_key = p_idempotency_key;
    return jsonb_build_object(
      'ok', true, 'claimed', false, 'logId', v_existing_log.id,
      'status', v_existing_log.status, 'provider', v_existing_log.provider,
      'sentAt', v_existing_log.sent_at, 'messageId', v_existing_log.message_id,
      'errorCode', v_existing_log.error_code
    );
  end if;

  return jsonb_build_object(
    'ok', true, 'claimed', true, 'logId', v_log_id,
    'credit', v_credit, 'iban', v_iban, 'recipient', v_email, 'remaining', v_remaining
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
  v_updated_credits jsonb;
  v_sent_at timestamptz := coalesce(p_sent_at, now());
  v_typed boolean := false;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception using errcode = '42501', message = 'SERVICE_ROLE_REQUIRED';
  end if;
  if p_provider is null or p_provider not in ('gmail', 'smtp') then
    return jsonb_build_object('ok', false, 'code', 'INVALID_PROVIDER');
  end if;

  select * into v_log
  from public.reminder_logs
  where id = p_log_id and user_id = p_user_id
  for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'REMINDER_LOG_NOT_FOUND');
  end if;
  if v_log.status = 'sent' then
    return jsonb_build_object(
      'ok', true, 'provider', v_log.provider,
      'sentAt', v_log.sent_at, 'messageId', v_log.message_id
    );
  end if;
  if v_log.status <> 'pending' then
    return jsonb_build_object('ok', false, 'code', 'REMINDER_NOT_PENDING');
  end if;

  update public.reminder_logs
  set status = 'sent', provider = p_provider, sent_at = v_sent_at,
      message_id = p_message_id, error_code = null, updated_at = now()
  where id = p_log_id and user_id = p_user_id;

  select exists (
    select 1 from public.user_typed_migration_state
    where user_id = p_user_id and status = 'ready'
  ) into v_typed;
  if v_typed then
    if to_regclass('public.user_app_state') is not null then
      perform 1 from public.user_app_state where user_id = p_user_id for update;
    end if;
    perform public.append_user_typed_reminder_history(
      p_user_id, v_log.credit_id, v_log.id::text, v_sent_at,
      p_provider, v_log.recipient, p_message_id, false
    );
  else
    select data into v_data
    from public.user_app_state
    where user_id = p_user_id
    for update;
    if found and coalesce(jsonb_typeof(v_data -> 'credits'), '') = 'array' then
      select coalesce(jsonb_agg(
        case
          when credit.value ->> 'id' = v_log.credit_id then
            jsonb_set(
              credit.value,
              '{remindersSent}',
              (case
                when coalesce(jsonb_typeof(credit.value -> 'remindersSent'), '') = 'array'
                  then credit.value -> 'remindersSent'
                else '[]'::jsonb
              end) || jsonb_build_array(jsonb_build_object(
                'id', v_log.id, 'sentAt', v_sent_at, 'provider', p_provider,
                'recipient', v_log.recipient, 'messageId', p_message_id
              )),
              true
            )
          else credit.value
        end order by credit.position
      ), '[]'::jsonb)
        into v_updated_credits
      from jsonb_array_elements(v_data -> 'credits') with ordinality as credit(value, position);
      update public.user_app_state
      set data = jsonb_set(v_data, '{credits}', v_updated_credits, true), updated_at = now()
      where user_id = p_user_id;
    end if;
  end if;

  return jsonb_build_object(
    'ok', true, 'provider', p_provider, 'sentAt', v_sent_at, 'messageId', p_message_id
  );
end;
$$;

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
  v_typed boolean := false;
  v_existing public.debt_reminder_batches%rowtype;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception using errcode = '42501', message = 'SERVICE_ROLE_REQUIRED';
  end if;
  if p_user_id is null or p_idempotency_key is null or p_credit_ids is null
    or cardinality(p_credit_ids) = 0
    or exists (
      select 1 from unnest(p_credit_ids) as requested(credit_id)
      where nullif(btrim(requested.credit_id), '') is null
    )
    or cardinality(p_credit_ids) <> (
      select count(distinct requested.credit_id)
      from unnest(p_credit_ids) as requested(credit_id)
    )
  then
    return jsonb_build_object('ok', false, 'code', 'INVALID_REQUEST');
  end if;

  select * into v_existing
  from public.debt_reminder_batches
  where user_id = p_user_id and idempotency_key = p_idempotency_key
  for update;
  if found then
    if v_existing.credit_ids <> p_credit_ids then
      return jsonb_build_object('ok', false, 'code', 'IDEMPOTENCY_CONFLICT');
    end if;
    return jsonb_build_object(
      'ok', true, 'claimed', false, 'batchId', v_existing.id,
      'creditIds', v_existing.credit_ids, 'status', v_existing.status,
      'provider', v_existing.provider, 'sentAt', v_existing.sent_at,
      'messageId', v_existing.message_id, 'errorCode', v_existing.error_code,
      'recipient', v_existing.recipient
    );
  end if;

  select exists (
    select 1 from public.user_typed_migration_state
    where user_id = p_user_id and status = 'ready'
  ) into v_typed;
  if v_typed then
    if to_regclass('public.user_app_state') is not null then
      perform 1 from public.user_app_state where user_id = p_user_id for update;
    end if;
    perform 1
    from public.user_typed_migration_state
    where user_id = p_user_id and status = 'ready'
    for update;
    v_data := public.read_user_typed_state_internal(p_user_id);
  else
    select state.data into v_data
    from public.user_app_state as state
    where state.user_id = p_user_id
    for update;
    if not found then
      return jsonb_build_object('ok', false, 'code', 'USER_STATE_NOT_FOUND');
    end if;
  end if;
  if coalesce(jsonb_typeof(v_data -> 'credits'), '') <> 'array' then
    return jsonb_build_object('ok', false, 'code', 'CREDIT_NOT_FOUND');
  end if;

  for v_credit_id in
    select requested.credit_id
    from unnest(p_credit_ids) with ordinality as requested(credit_id, position)
    order by requested.position
  loop
    select credit.value into v_credit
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
      btrim(coalesce(v_credit ->> 'persona', '')), '[[:space:]]+', ' ', 'g'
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
      select account.value into v_account
      from jsonb_array_elements(v_data -> 'accounts') with ordinality as account(value, position)
      where account.value ->> 'id' = v_credit ->> 'contoRimborso'
        and nullif(btrim(account.value ->> 'iban'), '') is not null
      order by account.position
      limit 1;
      if v_account is null then
        select account.value into v_account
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
    user_id, idempotency_key, credit_ids, recipient
  )
  values (p_user_id, p_idempotency_key, p_credit_ids, v_recipient)
  on conflict (user_id, idempotency_key) do nothing
  returning id into v_batch_id;
  if v_batch_id is null then
    select * into v_existing
    from public.debt_reminder_batches
    where user_id = p_user_id and idempotency_key = p_idempotency_key
    for update;
    if v_existing.credit_ids <> p_credit_ids then
      return jsonb_build_object('ok', false, 'code', 'IDEMPOTENCY_CONFLICT');
    end if;
    return jsonb_build_object(
      'ok', true, 'claimed', false, 'batchId', v_existing.id,
      'creditIds', v_existing.credit_ids, 'status', v_existing.status,
      'provider', v_existing.provider, 'sentAt', v_existing.sent_at,
      'messageId', v_existing.message_id, 'errorCode', v_existing.error_code,
      'recipient', v_existing.recipient
    );
  end if;

  return jsonb_build_object(
    'ok', true, 'claimed', true, 'batchId', v_batch_id,
    'creditIds', p_credit_ids, 'person', v_person, 'recipient', v_recipient,
    'credits', v_credits, 'total', v_total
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
  v_typed boolean := false;
  v_credit_id text;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception using errcode = '42501', message = 'SERVICE_ROLE_REQUIRED';
  end if;
  if p_provider not in ('gmail', 'smtp', 'resend') then
    return jsonb_build_object('ok', false, 'code', 'INVALID_PROVIDER');
  end if;

  select * into v_batch
  from public.debt_reminder_batches
  where id = p_batch_id and user_id = p_user_id
  for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'REMINDER_BATCH_NOT_FOUND');
  end if;
  if v_batch.status = 'sent' then
    return jsonb_build_object(
      'ok', true, 'provider', v_batch.provider,
      'sentAt', v_batch.sent_at, 'messageId', v_batch.message_id
    );
  end if;
  if v_batch.status <> 'pending' then
    return jsonb_build_object('ok', false, 'code', 'REMINDER_BATCH_NOT_PENDING');
  end if;

  update public.debt_reminder_batches
  set status = 'sent', provider = p_provider, sent_at = v_sent_at,
      message_id = p_message_id, error_code = null, updated_at = now()
  where id = p_batch_id and user_id = p_user_id;

  select exists (
    select 1 from public.user_typed_migration_state
    where user_id = p_user_id and status = 'ready'
  ) into v_typed;
  if v_typed then
    if to_regclass('public.user_app_state') is not null then
      perform 1 from public.user_app_state where user_id = p_user_id for update;
    end if;
    foreach v_credit_id in array v_batch.credit_ids
    loop
      perform public.append_user_typed_reminder_history(
        p_user_id, v_credit_id, v_batch.id::text, v_sent_at,
        p_provider, v_batch.recipient, p_message_id, true
      );
    end loop;
  else
    select data into v_data
    from public.user_app_state
    where user_id = p_user_id
    for update;
    if found and coalesce(jsonb_typeof(v_data -> 'credits'), '') = 'array' then
      v_history := jsonb_build_array(jsonb_build_object(
        'id', v_batch.id, 'sentAt', v_sent_at, 'provider', p_provider,
        'recipient', v_batch.recipient, 'messageId', p_message_id, 'batch', true
      ));
      select coalesce(jsonb_agg(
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
        end order by credit.position
      ), '[]'::jsonb)
        into v_updated_credits
      from jsonb_array_elements(v_data -> 'credits') with ordinality as credit(value, position);
      update public.user_app_state
      set data = jsonb_set(v_data, '{credits}', v_updated_credits, true), updated_at = now()
      where user_id = p_user_id;
    end if;
  end if;

  return jsonb_build_object(
    'ok', true, 'batchId', v_batch.id, 'provider', p_provider,
    'sentAt', v_sent_at, 'messageId', p_message_id,
    'recipient', v_batch.recipient, 'creditIds', v_batch.credit_ids
  );
end;
$$;

revoke all on function public.append_user_typed_reminder_history(uuid, text, text, timestamptz, text, text, text, boolean) from public, anon, authenticated;
revoke all on function public.claim_debt_reminder(uuid, text, uuid, text) from public, anon, authenticated;
revoke all on function public.finish_debt_reminder(uuid, uuid, text, text, timestamptz) from public, anon, authenticated;
revoke all on function public.claim_debt_reminder_batch(uuid, text[], uuid) from public, anon, authenticated;
revoke all on function public.finish_debt_reminder_batch(uuid, uuid, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.claim_debt_reminder(uuid, text, uuid, text) to service_role;
grant execute on function public.finish_debt_reminder(uuid, uuid, text, text, timestamptz) to service_role;
grant execute on function public.claim_debt_reminder_batch(uuid, text[], uuid) to service_role;
grant execute on function public.finish_debt_reminder_batch(uuid, uuid, text, text, timestamptz) to service_role;
