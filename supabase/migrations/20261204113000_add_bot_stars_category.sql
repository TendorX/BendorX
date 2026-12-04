-- Add the Bot stars category for Telegram bots.
begin;

insert into public.categories (slug, title, icon, sort, active)
values ('bot-stars', 'Bot stars', '⭐', 300, true)
on conflict (slug) do update
set title = excluded.title,
    icon = excluded.icon,
    sort = excluded.sort,
    active = true;

notify pgrst, 'reload schema';
commit;
