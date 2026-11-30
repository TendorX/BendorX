alter table public.communities
  add column if not exists owner_verified boolean not null default false;

comment on column public.communities.owner_verified is
  'Whether the community owner/admin was verified through the Bendor-X Telegram bot or manually by staff.';
