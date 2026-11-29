-- Store Telegram profile photos for moderation and account-related UI.
begin;
alter table public.profiles add column if not exists photo_url text;
commit;
