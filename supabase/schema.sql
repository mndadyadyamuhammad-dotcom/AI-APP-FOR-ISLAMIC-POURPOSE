-- ===========================================================================
-- Abumusa AI — Supabase schema, indexes and Row Level Security
-- Run this once in the Supabase SQL editor (Project → SQL → New query).
-- Safe to run again: every statement is idempotent.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  display_name text not null default '',
  language text not null default 'auto',
  theme text not null default 'light',
  created_at timestamptz not null default now()
);

create unique index if not exists profiles_email_key on public.profiles (lower(email));

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null default 'New conversation',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists conversations_user_updated_idx
  on public.conversations (user_id, updated_at desc);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'system')),
  content text not null,
  created_at timestamptz not null default now()
);

create index if not exists messages_conversation_idx
  on public.messages (conversation_id, created_at);

-- ---------------------------------------------------------------------------
-- Row Level Security: a user can only ever reach their own rows.
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;

drop policy if exists "profiles are private to their owner" on public.profiles;
create policy "profiles are private to their owner"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "users insert their own profile" on public.profiles;
create policy "users insert their own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "users update their own profile" on public.profiles;
create policy "users update their own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "users delete their own profile" on public.profiles;
create policy "users delete their own profile"
  on public.profiles for delete
  using (auth.uid() = id);

drop policy if exists "conversations are private to their owner" on public.conversations;
create policy "conversations are private to their owner"
  on public.conversations for select
  using (auth.uid() = user_id);

drop policy if exists "users create their own conversations" on public.conversations;
create policy "users create their own conversations"
  on public.conversations for insert
  with check (auth.uid() = user_id);

drop policy if exists "users update their own conversations" on public.conversations;
create policy "users update their own conversations"
  on public.conversations for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "users delete their own conversations" on public.conversations;
create policy "users delete their own conversations"
  on public.conversations for delete
  using (auth.uid() = user_id);

drop policy if exists "messages are private to their owner" on public.messages;
create policy "messages are private to their owner"
  on public.messages for select
  using (auth.uid() = user_id);

drop policy if exists "users create their own messages" on public.messages;
create policy "users create their own messages"
  on public.messages for insert
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.conversations c
      where c.id = conversation_id and c.user_id = auth.uid()
    )
  );

drop policy if exists "users update their own messages" on public.messages;
create policy "users update their own messages"
  on public.messages for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "users delete their own messages" on public.messages;
create policy "users delete their own messages"
  on public.messages for delete
  using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Create a profile row automatically for every new Supabase Auth user.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'name', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
