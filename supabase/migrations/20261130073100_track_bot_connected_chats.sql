create table if not exists public.bot_connected_chats (
  chat_id bigint primary key,
  title text not null default '',
  username text,
  chat_type text not null check (chat_type in ('group', 'supergroup', 'channel')),
  bot_status text not null check (bot_status in ('creator', 'administrator', 'member', 'restricted', 'left', 'kicked')),
  added_by_tid bigint,
  updated_at timestamptz not null default now()
);

create index if not exists bot_connected_chats_status_updated_idx
  on public.bot_connected_chats (bot_status, updated_at desc);

alter table public.bot_connected_chats enable row level security;
revoke all on table public.bot_connected_chats from anon, authenticated;
grant select, insert, update, delete on table public.bot_connected_chats to service_role;
