-- Run once in Supabase: Dashboard → SQL Editor → New query → paste → Run.

create table conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null,
  ended_at timestamptz, -- set when the learner ends the chat
  roadmap jsonb, -- current phase: { number, title, topics, done }
  created_at timestamptz not null default now()
);

create table messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references conversations on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  role text not null check (role in ('user', 'tutor')),
  text text not null,
  diagram jsonb, -- boxes and arrows drawn beside a tutor reply
  created_at timestamptz not null default now()
);

create index on conversations (user_id, created_at desc);
create index on messages (conversation_id, created_at);

-- New Supabase projects don't expose SQL-created tables to the API until granted.
grant select, insert, update, delete on conversations, messages to authenticated;

-- Each user can only see and write their own rows.
alter table conversations enable row level security;
alter table messages enable row level security;

create policy "own conversations" on conversations
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "own messages" on messages
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from conversations c where c.id = conversation_id and c.user_id = (select auth.uid()))
  );
