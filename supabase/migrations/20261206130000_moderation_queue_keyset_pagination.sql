-- Bendor-X: bounded keyset pagination for all moderation queue streams.
-- Existing pending records remain in place; each stream keeps its established ordering.
begin;

create or replace function public.tx_queue_page(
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
      m.id, m.title, m.username, m.link, m.description, m.kind,
      m.category_id, c.title as category, m.tags, m.owner_tid,
      m.created_at, m.avatar_path, p.name as owner, p.username as owner_username,
      row_number() over (order by m.created_at desc, m.id desc) as rn
    from public.communities m
    left join public.categories c on c.id = m.category_id
    left join public.profiles p on p.tid = m.owner_tid
    where m.status = 'pending'
      and m.deleted_at is null
      and (
        p_cursor_created_at is null
        or (m.created_at, m.id) < (p_cursor_created_at, p_cursor_id)
      )
    order by m.created_at desc, m.id desc
    limit (p_limit + 1)
  ),
  visible as (select * from page where rn <= p_limit),
  last_row as (
    select created_at, id from visible
    order by created_at asc, id asc limit 1
  )
  select jsonb_build_object(
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'title', title, 'username', username, 'link', link,
        'description', description, 'kind', kind, 'category_id', category_id,
        'category', category, 'tags', tags,
        'owner', coalesce(owner, 'Пользователь Telegram'),
        'owner_username', owner_username, 'owner_tid', owner_tid::text,
        'at', created_at, 'avatar_path', avatar_path
      ) order by created_at desc, id desc)
      from visible
    ), '[]'::jsonb),
    'has_more', (select count(*) > p_limit from page),
    'next_cursor', (select jsonb_build_object('created_at', created_at, 'id', id) from last_row)
  ) into v_result;

  return v_result;
end;
$function$;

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
        'category_ids', c.category_ids, 'avatar_path', c.avatar_path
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

create or replace function public.tx_report_queue_page(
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
      r.id, r.community_id, r.reporter_tid, r.category, r.description,
      r.created_at, c.title, c.username, c.link, c.description as community_description,
      c.kind, c.avatar_path, p.name as reporter_name,
      p.username as reporter_username, p.photo_url as reporter_photo_url,
      row_number() over (order by r.created_at asc, r.id asc) as rn
    from public.community_reports r
    join public.communities c on c.id = r.community_id
    left join public.profiles p on p.tid = r.reporter_tid
    where r.status = 'pending'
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
        'type', 'report', 'id', id, 'report_id', id, 'community_id', community_id,
        'reporter_tid', reporter_tid, 'category', category, 'report_description', description,
        'at', created_at, 'title', title, 'username', username, 'link', link,
        'description', community_description, 'kind', kind, 'avatar_path', avatar_path,
        'reporter', coalesce(reporter_name, 'Пользователь Telegram'),
        'reporter_username', reporter_username, 'reporter_photo_url', reporter_photo_url
      ) order by created_at asc, id asc)
      from visible
    ), '[]'::jsonb),
    'has_more', (select count(*) > p_limit from page),
    'next_cursor', (select jsonb_build_object('created_at', created_at, 'id', id) from last_row)
  ) into v_result;

  return v_result;
end;
$function$;

revoke all on function public.tx_queue_page(bigint,timestamptz,bigint,integer) from public, anon, authenticated;
revoke all on function public.tx_edit_queue_page(bigint,timestamptz,bigint,integer) from public, anon, authenticated;
revoke all on function public.tx_report_queue_page(bigint,timestamptz,bigint,integer) from public, anon, authenticated;
grant execute on function public.tx_queue_page(bigint,timestamptz,bigint,integer) to service_role;
grant execute on function public.tx_edit_queue_page(bigint,timestamptz,bigint,integer) to service_role;
grant execute on function public.tx_report_queue_page(bigint,timestamptz,bigint,integer) to service_role;

notify pgrst, 'reload schema';
commit;
