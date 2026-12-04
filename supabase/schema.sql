-- Roommate Expense Manager schema. Safe to run more than once.
-- All money columns are integer cents.

create extension if not exists pgcrypto;

create table if not exists households (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  fund_goal_cents integer not null default 0,
  created_at timestamptz not null default now()
);

-- Unit number shown next to the household name (for example 3301).
alter table households add column if not exists unit text;

create table if not exists members (
  user_id uuid not null references auth.users(id) on delete cascade,
  household_id uuid not null references households(id) on delete cascade,
  display_name text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, household_id)
);

create table if not exists expenses (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  description text not null,
  amount_cents integer not null check (amount_cents > 0),
  paid_by uuid not null references auth.users(id),
  category text not null default 'other',
  source text not null default 'manual',
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

-- One row per person per expense. item_name is set for receipt items.
create table if not exists expense_shares (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references expenses(id) on delete cascade,
  user_id uuid not null references auth.users(id),
  share_cents integer not null check (share_cents >= 0),
  item_name text
);

-- Simulated settle-ups. No real money moves.
create table if not exists payments (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  from_user uuid not null references auth.users(id),
  to_user uuid not null references auth.users(id),
  amount_cents integer not null check (amount_cents > 0),
  created_at timestamptz not null default now()
);

create table if not exists shopping_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  name text not null,
  added_by uuid references auth.users(id),
  bought boolean not null default false,
  price_cents integer,
  bought_by uuid references auth.users(id),
  paid_from_pool boolean not null default false,
  created_at timestamptz not null default now()
);

-- Signed amounts: contributions are positive, pool purchases are negative.
create table if not exists pool_ledger (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  user_id uuid references auth.users(id),
  amount_cents integer not null,
  note text not null,
  created_at timestamptz not null default now()
);

create table if not exists bills (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  name text not null,
  amount_cents integer not null check (amount_cents > 0),
  due_date date not null,
  recurrence text not null default 'none' check (recurrence in ('none','weekly','monthly')),
  created_at timestamptz not null default now()
);

create table if not exists polls (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  question text not null,
  options jsonb not null,
  status text not null default 'open' check (status in ('open','closed')),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists votes (
  poll_id uuid not null references polls(id) on delete cascade,
  user_id uuid not null references auth.users(id),
  option_index integer not null,
  created_at timestamptz not null default now(),
  primary key (poll_id, user_id)
);

create table if not exists fund_plans (
  household_id uuid not null references households(id) on delete cascade,
  user_id uuid not null references auth.users(id),
  amount_cents integer not null check (amount_cents > 0),
  frequency text not null check (frequency in ('weekly','monthly')),
  next_due date not null,
  primary key (household_id, user_id)
);

create table if not exists fund_contributions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  user_id uuid not null references auth.users(id),
  amount_cents integer not null check (amount_cents > 0),
  created_at timestamptz not null default now()
);

-- Membership helper used by every row level security policy.
create or replace function is_household_member(h uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from members where household_id = h and user_id = auth.uid()
  );
$$;

-- Row level security: users only see and change rows of their own household.
do $$
declare
  t text;
begin
  foreach t in array array[
    'households','members','expenses','expense_shares','payments','shopping_items',
    'pool_ledger','bills','polls','votes','fund_plans','fund_contributions'
  ]
  loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

-- Tables with a household_id column.
do $$
declare
  t text;
begin
  foreach t in array array[
    'expenses','payments','shopping_items','pool_ledger','bills','polls','fund_plans','fund_contributions'
  ]
  loop
    execute format('drop policy if exists %I on %I', t || '_household', t);
    execute format(
      'create policy %I on %I for all using (is_household_member(household_id)) with check (is_household_member(household_id))',
      t || '_household', t
    );
  end loop;
end $$;

drop policy if exists households_member on households;
create policy households_member on households for all
  using (is_household_member(id)) with check (is_household_member(id));

drop policy if exists members_household on members;
create policy members_household on members for select
  using (is_household_member(household_id));

drop policy if exists expense_shares_household on expense_shares;
create policy expense_shares_household on expense_shares for all
  using (exists (select 1 from expenses e where e.id = expense_id and is_household_member(e.household_id)))
  with check (exists (select 1 from expenses e where e.id = expense_id and is_household_member(e.household_id)));

-- Votes: members of the poll's household can read; each person writes only their own vote.
drop policy if exists votes_read on votes;
create policy votes_read on votes for select
  using (exists (select 1 from polls p where p.id = poll_id and is_household_member(p.household_id)));

drop policy if exists votes_write on votes;
create policy votes_write on votes for insert
  with check (user_id = auth.uid()
    and exists (select 1 from polls p where p.id = poll_id and p.status = 'open' and is_household_member(p.household_id)));

drop policy if exists votes_update on votes;
create policy votes_update on votes for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid()
    and exists (select 1 from polls p where p.id = poll_id and p.status = 'open'));

drop policy if exists votes_delete on votes;
create policy votes_delete on votes for delete using (user_id = auth.uid());

-- The shared pool can never go below $0, even if a client forgets to check.
create or replace function enforce_pool_not_negative()
returns trigger
language plpgsql
as $$
begin
  if (select coalesce(sum(amount_cents), 0) from pool_ledger where household_id = new.household_id)
     + new.amount_cents < 0 then
    raise exception 'The pool balance cannot go below $0';
  end if;
  return new;
end;
$$;

drop trigger if exists pool_not_negative on pool_ledger;
create trigger pool_not_negative before insert on pool_ledger
  for each row execute function enforce_pool_not_negative();

-- ---------------------------------------------------------------------------
-- Who has paid their share of each bill. One row per bill per roommate.
-- ---------------------------------------------------------------------------
create table if not exists bill_payments (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references bills(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'unpaid' check (status in ('paid','unpaid')),
  paid_at timestamptz,
  unique (bill_id, user_id)
);

-- ---------------------------------------------------------------------------
-- Disputes on an expense: a reason, an optional note, and the suggestion that was shown.
-- ---------------------------------------------------------------------------
create table if not exists expense_disputes (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references expenses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  reason text not null check (reason in ('not_mine','wrong_amount','share_off','already_paid')),
  note text,
  ai_suggestion text,
  status text not null default 'open',
  created_at timestamptz not null default now()
);

alter table bill_payments enable row level security;
alter table expense_disputes enable row level security;

-- Only members of the household that owns the bill (or expense) can read and write these rows.
drop policy if exists bill_payments_household on bill_payments;
create policy bill_payments_household on bill_payments for all
  using (exists (select 1 from bills b where b.id = bill_id and is_household_member(b.household_id)))
  with check (exists (select 1 from bills b where b.id = bill_id and is_household_member(b.household_id)));

drop policy if exists expense_disputes_household on expense_disputes;
create policy expense_disputes_household on expense_disputes for all
  using (exists (select 1 from expenses e where e.id = expense_id and is_household_member(e.household_id)))
  with check (exists (select 1 from expenses e where e.id = expense_id and is_household_member(e.household_id)));

-- A bought shopping item can be turned into a normal expense. This remembers which one.
alter table shopping_items add column if not exists expense_id uuid references expenses(id) on delete set null;

-- Note: pool_ledger and its trigger above stay in the database but the app no longer uses them
-- (we removed the shared pool on purpose: it duplicated what expenses already do).

-- ---------------------------------------------------------------------------
-- Round 3: who a shopping item is for, and direct messages between roommates.
-- ---------------------------------------------------------------------------
-- Who the item is for. Empty or null means everyone.
alter table shopping_items add column if not exists for_user_ids uuid[];

create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists messages_recipient_idx on messages (recipient_id, created_at desc);
create index if not exists messages_sender_idx on messages (sender_id, created_at desc);
alter table messages enable row level security;

-- You can read a message only if you sent it or it was sent to you.
drop policy if exists messages_read on messages;
create policy messages_read on messages for select
  using (sender_id = auth.uid() or recipient_id = auth.uid());

-- You can only send as yourself, to someone who shares a household with you.
drop policy if exists messages_send on messages;
create policy messages_send on messages for insert
  with check (
    sender_id = auth.uid()
    and exists (
      select 1 from members a join members b on a.household_id = b.household_id
      where a.user_id = auth.uid() and b.user_id = recipient_id
    )
  );

-- Only the person a message was sent to can mark it read (and nothing else changes).
drop policy if exists messages_mark_read on messages;
create policy messages_mark_read on messages for update
  using (recipient_id = auth.uid())
  with check (recipient_id = auth.uid());


-- Even the recipient may only change read_at, never the text or the people.
create or replace function messages_only_read_at() returns trigger language plpgsql as $$
begin
  if new.body <> old.body or new.sender_id <> old.sender_id or new.recipient_id <> old.recipient_id or new.created_at <> old.created_at then
    raise exception 'Only read_at can change on a message';
  end if;
  return new;
end;
$$;
drop trigger if exists messages_only_read_at on messages;
create trigger messages_only_read_at before update on messages for each row execute function messages_only_read_at();

-- ---------------------------------------------------------------------------
-- Upgrade path from version 2. Safe to run any number of times.
-- 1. Every column that has a default gets that default set again, so an older table that was created
--    without one (or with a different one) ends up the same as a fresh install.
-- 2. The shared pool is gone: its leftover column must never block an insert.
-- ---------------------------------------------------------------------------
alter table households alter column id set default gen_random_uuid();
alter table households alter column fund_goal_cents set default 0;
alter table households alter column created_at set default now();
alter table members alter column created_at set default now();
alter table expenses alter column id set default gen_random_uuid();
alter table expenses alter column category set default 'other';
alter table expenses alter column source set default 'manual';
alter table expenses alter column created_at set default now();
alter table expense_shares alter column id set default gen_random_uuid();
alter table payments alter column id set default gen_random_uuid();
alter table payments alter column created_at set default now();
alter table shopping_items alter column id set default gen_random_uuid();
alter table shopping_items alter column bought set default false;
alter table shopping_items alter column paid_from_pool set default false;
alter table shopping_items alter column created_at set default now();
alter table pool_ledger alter column id set default gen_random_uuid();
alter table pool_ledger alter column created_at set default now();
alter table bills alter column id set default gen_random_uuid();
alter table bills alter column recurrence set default 'none';
alter table bills alter column created_at set default now();
alter table polls alter column id set default gen_random_uuid();
alter table polls alter column status set default 'open';
alter table polls alter column created_at set default now();
alter table votes alter column created_at set default now();
alter table fund_contributions alter column id set default gen_random_uuid();
alter table fund_contributions alter column created_at set default now();
alter table bill_payments alter column id set default gen_random_uuid();
alter table bill_payments alter column status set default 'unpaid';
alter table expense_disputes alter column id set default gen_random_uuid();
alter table expense_disputes alter column status set default 'open';
alter table expense_disputes alter column created_at set default now();

-- Version 2 had the pool column paid_from_pool (NOT NULL). Version 3 never writes it, so relax it.
alter table shopping_items add column if not exists paid_from_pool boolean default false;
alter table shopping_items alter column paid_from_pool drop not null;
alter table shopping_items alter column paid_from_pool set default false;

-- Columns added in version 3 (also created above for fresh installs).
alter table households add column if not exists unit text;
alter table shopping_items add column if not exists expense_id uuid references expenses(id) on delete set null;
alter table messages alter column id set default gen_random_uuid();
alter table messages alter column created_at set default now();
