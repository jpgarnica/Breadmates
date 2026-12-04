-- Round 3 only: shopping "for" people and direct messages. Safe to run more than once.
-- (supabase/schema.sql already contains this. Use this file if you only want the new parts.)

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

