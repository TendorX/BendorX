
begin;

create table if not exists public.support_tickets (
  id bigserial primary key,
  user_tid bigint not null references public.profiles(tid) on delete cascade,
  subject text not null check (char_length(subject) between 4 and 120),
  category text not null check (category in ('account','community','payments','technical','other')),
  status text not null default 'open' check (status in ('open','in_progress','waiting_user','resolved','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz
);

create index if not exists support_tickets_user_updated_idx
  on public.support_tickets(user_tid, updated_at desc);
create index if not exists support_tickets_status_updated_idx
  on public.support_tickets(status, updated_at desc);

create table if not exists public.support_messages (
  id bigserial primary key,
  ticket_id bigint not null references public.support_tickets(id) on delete cascade,
  sender_tid bigint not null references public.profiles(tid) on delete cascade,
  sender_role text not null check (sender_role in ('user','staff')),
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);

create index if not exists support_messages_ticket_created_idx
  on public.support_messages(ticket_id, created_at asc);

alter table public.support_tickets enable row level security;
alter table public.support_messages enable row level security;

revoke all on table public.support_tickets from public, anon, authenticated;
revoke all on table public.support_messages from public, anon, authenticated;
grant all on table public.support_tickets to service_role;
grant all on table public.support_messages to service_role;

drop policy if exists deny_all_client on public.support_tickets;
create policy deny_all_client on public.support_tickets
  for all to anon, authenticated using (false) with check (false);

drop policy if exists deny_all_client on public.support_messages;
create policy deny_all_client on public.support_messages
  for all to anon, authenticated using (false) with check (false);

revoke all on sequence public.support_tickets_id_seq from public, anon, authenticated;
revoke all on sequence public.support_messages_id_seq from public, anon, authenticated;
grant usage, select, update on sequence public.support_tickets_id_seq to service_role;
grant usage, select, update on sequence public.support_messages_id_seq to service_role;

commit;
