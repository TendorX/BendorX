-- Store Bendor-X improvement suggestions sent from the Profile section.
begin;
create table if not exists public.improvement_suggestions (
  id bigserial primary key,
  user_tid bigint not null,
  username text,
  display_name text,
  message text not null,
  created_at timestamptz not null default now()
);
create index if not exists improvement_suggestions_created_at_idx on public.improvement_suggestions (created_at desc);
alter table public.improvement_suggestions enable row level security;
-- Writes are performed only by the verified API using the service role. No direct client policies are defined.
commit;
