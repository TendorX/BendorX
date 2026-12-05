begin;

-- Serialize replacement of a user's full subscription set. Without a per-user
-- row lock, concurrent saves can interleave DELETE and INSERT statements,
-- leaving a union of two selections or failing on the primary key.
create or replace function public.tx_save_category_subscriptions(
  p_tid bigint,
  p_community_category_ids integer[] default '{}',
  p_bot_category_ids integer[] default '{}'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_community_ids integer[] := coalesce(p_community_category_ids, '{}'::integer[]);
  v_bot_ids integer[] := coalesce(p_bot_category_ids, '{}'::integer[]);
  v_locked_tid bigint;
begin
  if p_tid is null or p_tid <= 0 then
    raise exception 'Некорректный пользователь';
  end if;

  -- The API creates/updates the authenticated profile before dispatching.
  -- Locking it serializes all subscription replacements for this Telegram ID.
  select p.tid into v_locked_tid
  from public.profiles p
  where p.tid = p_tid
  for update;

  if not found then
    raise exception 'Профиль пользователя не найден';
  end if;

  if cardinality(v_community_ids) > 50 or cardinality(v_bot_ids) > 50 then
    raise exception 'Можно выбрать не более 50 категорий в каждом разделе';
  end if;

  if exists (
    select 1
    from unnest(v_community_ids) selected(id)
    left join public.categories c on c.id = selected.id and c.active
    where c.id is null or c.slug like 'bot-%'
  ) then
    raise exception 'Выбрана недействующая категория каналов и чатов';
  end if;

  if exists (
    select 1
    from unnest(v_bot_ids) selected(id)
    left join public.categories c on c.id = selected.id and c.active
    where c.id is null or c.slug not like 'bot-%'
  ) then
    raise exception 'Выбрана недействующая категория ботов';
  end if;

  delete from public.category_subscriptions where tid = p_tid;

  insert into public.category_subscriptions(tid, category_id, content_type)
  select p_tid, selected.id, 'communities'
  from (select distinct unnest(v_community_ids) as id) selected;

  insert into public.category_subscriptions(tid, category_id, content_type)
  select p_tid, selected.id, 'bots'
  from (select distinct unnest(v_bot_ids) as id) selected;

  return jsonb_build_object(
    'communities', to_jsonb(v_community_ids),
    'bots', to_jsonb(v_bot_ids)
  );
end;
$function$;

revoke all on function public.tx_save_category_subscriptions(bigint, integer[], integer[]) from public, anon, authenticated;
grant execute on function public.tx_save_category_subscriptions(bigint, integer[], integer[]) to service_role;

notify pgrst, 'reload schema';
commit;
