begin;

-- Include the existing website URL in the current version shown to moderators.
create or replace function public.tx_edit_queue_page(
  p_actor bigint,
  p_cursor_created_at timestamptz default null,
  p_cursor_id bigint default null,
  p_limit integer default 50
) returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  v_result jsonb;
begin
  if not public.tx_is_staff(p_actor) then
    raise exception 'Недостаточно прав' using errcode = 'TX403';
  end if;
  if p_limit < 1 or p_limit > 100 then
    raise exception 'Некорректный размер страницы' using errcode = 'TX004';
  end if;
  if (p_cursor_created_at is null) <> (p_cursor_id is null) then
    raise exception 'Некорректный курсор очереди' using errcode = 'TX004';
  end if;

  with page as (
    select
      r.id, r.community_id, r.owner_tid, r.created_at, r.payload,
      c.title, c.username, c.description, c.avatar_path, c.kind,
      p.name as owner,
      (
        select string_agg(cat.title, ', ' order by cat.sort, cat.id)
        from public.categories cat
        where cat.id = any(coalesce(nullif(c.category_ids, '{}'::integer[]), array[c.category_id]))
      ) as category,
      jsonb_build_object(
        'title', c.title, 'description', c.description, 'kind', c.kind,
        'category_ids', c.category_ids, 'avatar_path', c.avatar_path, 'website_url', c.website_url
      ) as current,
      row_number() over (order by r.created_at asc, r.id asc) as rn
    from public.community_edit_revisions r
    join public.communities c on c.id = r.community_id
    left join public.profiles p on p.tid = r.owner_tid
    where r.status = 'pending'
      and c.deleted_at is null
      and (
        p_cursor_created_at is null
        or (r.created_at, r.id) > (p_cursor_created_at, p_cursor_id)
      )
    order by r.created_at asc, r.id asc
    limit (p_limit + 1)
  ),
  visible as (select * from page where rn <= p_limit),
  last_row as (
    select created_at, id from visible
    order by created_at desc, id desc limit 1
  )
  select jsonb_build_object(
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'type', 'edit', 'id', id, 'revision_id', id,
        'community_id', community_id, 'title', title, 'username', username,
        'description', description, 'avatar_path', avatar_path, 'kind', kind,
        'category', category, 'owner', owner, 'owner_tid', owner_tid,
        'at', created_at, 'current', current, 'proposed', payload
      ) order by created_at asc, id asc)
      from visible
    ), '[]'::jsonb),
    'has_more', (select count(*) > p_limit from page),
    'next_cursor', (select jsonb_build_object('created_at', created_at, 'id', id) from last_row)
  ) into v_result;

  return v_result;
end;
$function$;

notify pgrst, 'reload schema';

commit;
