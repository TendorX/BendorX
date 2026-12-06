begin;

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

revoke all on function public.tx_report_queue_page(bigint,timestamptz,bigint,integer) from public, anon, authenticated;
grant execute on function public.tx_report_queue_page(bigint,timestamptz,bigint,integer) to service_role;

notify pgrst, 'reload schema';
commit;
