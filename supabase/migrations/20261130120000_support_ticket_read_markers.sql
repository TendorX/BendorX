alter table public.support_tickets
  add column if not exists user_read_at timestamptz,
  add column if not exists staff_read_at timestamptz;

create index if not exists support_tickets_user_unread_idx
  on public.support_tickets (user_tid, user_read_at);

create index if not exists support_tickets_staff_unread_idx
  on public.support_tickets (staff_read_at, updated_at);
