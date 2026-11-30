alter table public.promotions drop constraint if exists promotions_duration_days_check;

alter table public.promotions
  add constraint promotions_duration_days_check
  check (duration_days >= 0 and duration_days <= 3650);
