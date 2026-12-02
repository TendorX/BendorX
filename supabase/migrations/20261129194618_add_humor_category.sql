-- Bendor-X: add the «Юмор» category.
-- Safe to run more than once.
begin;

insert into public.categories (slug, title, icon, sort, active)
values ('humor', 'Юмор', '😂', 95, true)
on conflict (slug) do update
set title = excluded.title,
    icon = excluded.icon,
    sort = excluded.sort,
    active = true;

notify pgrst, 'reload schema';
commit;
