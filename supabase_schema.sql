-- ============================================
-- AI Legal & Startup Assistant - Database Schema
-- Run this in Supabase SQL Editor
-- ============================================

-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- ============================================
-- Table: profiles
-- Stores user roles and preferences
-- ============================================
create table profiles (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('lawyer', 'founder')),
  experience text,
  purpose text,
  created_at timestamp with time zone default timezone('utc'::text, now()),
  updated_at timestamp with time zone default timezone('utc'::text, now())
);

comment on table profiles is 'User profiles with role and preferences';
comment on column profiles.role is 'User role: lawyer or founder';
comment on column profiles.experience is 'User experience level';
comment on column profiles.purpose is 'User purpose/background info';

-- Indexes
create index idx_profiles_user_id on profiles (user_id);
create index idx_profiles_role on profiles (role);
create index idx_profiles_created_at on profiles (created_at);

-- ============================================
-- Table: chats
-- Stores chat sessions
-- ============================================
create table chats (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'New Chat',
  created_at timestamp with time zone default timezone('utc'::text, now()),
  updated_at timestamp with time zone default timezone('utc'::text, now())
);

comment on table chats is 'Chat sessions';
comment on column chats.title is 'Chat title (auto-generated or user-edited)';

-- Indexes
create index idx_chats_user_id on chats (user_id);
create index idx_chats_created_at on chats (created_at);

-- ============================================
-- Table: messages
-- Stores chat messages
-- ============================================
create table messages (
  id uuid primary key default uuid_generate_v4(),
  chat_id uuid not null references chats(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  created_at timestamp with time zone default timezone('utc'::text, now())
);

comment on table messages is 'Chat messages';
comment on column messages.role is 'Message role: user or assistant';
comment on column messages.content is 'Message content';

-- Indexes
create index idx_messages_chat_id on messages (chat_id);
create index idx_messages_chat_created on messages (chat_id, created_at);

-- ============================================
-- Row Level Security (RLS) Policies
-- ============================================

-- profiles table policies
alter table profiles enable row level security;

create policy "Users can view own profile" on profiles
  for select using (auth.uid() = user_id);

create policy "Users can insert own profile" on profiles
  for insert with check (auth.uid() = user_id);

create policy "Users can update own profile" on profiles
  for update using (auth.uid() = user_id);

-- chats table policies
alter table chats enable row level security;

create policy "Users can view own chats" on chats
  for select using (auth.uid() = user_id);

create policy "Users can insert own chats" on chats
  for insert with check (auth.uid() = user_id);

create policy "Users can update own chats" on chats
  for update using (auth.uid() = user_id);

-- messages table policies
alter table messages enable row level security;

create policy "Users can view own chat messages" on messages
  for select using (
    chat_id in (select id from chats where user_id = auth.uid())
  );

create policy "Users can insert own messages" on messages
  for insert with check (
    chat_id in (select id from chats where user_id = auth.uid())
  );

-- ============================================
-- Optional: Function to auto-update updated_at
-- ============================================

create or replace function handle_updated_at()
returns trigger as $$
begin
  new.updated_at = timezone('utc'::text, now());
  return new;
end;
$$ language plpgsql;

create trigger update_profiles_updated_at
  before update on profiles
  for each row
  execute function handle_updated_at();

create trigger update_chats_updated_at
  before update on chats
  for each row
  execute function handle_updated_at();

-- ============================================
-- Verify setup
-- ============================================

-- Check tables
\dt

-- Check policies
select * from pg_policies;

echo "✅ Database schema created successfully!";
