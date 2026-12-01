-- Keep public category counts consistent with the visible catalog.
-- Also pin SECURITY DEFINER resolution to an empty search_path.
begin;

create or replace function public.tx_categories()
returns table(id integer, slug text, title text, icon text, groups bigint)
language sql
stable
security definer
set search_path = ''
as $function$
  select
    c.id,
    c.slug,
    c.title,
    c.icon,
    (
      select count(*)
      from public.communities m
      where m.status = 'approved'
        and m.deleted_at is null
        and c.id = any(
          coalesce(
            nullif(m.category_ids, '{}'::integer[]),
            array[m.category_id]
          )
        )
    )
  from public.categories c
  where c.active
  order by c.sort, c.id
$function$;

commit;
