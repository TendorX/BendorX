create or replace function public.tx_admin_delete(p_actor bigint, p_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_title text;
begin
  if not coalesce(
    (
      select p.role in ('master_admin', 'admin', 'moderator')
             and not p.banned
      from public.profiles p
      where p.tid = p_actor
    ),
    false
  ) then
    raise exception 'Недостаточно прав' using errcode = 'TX403';
  end if;

  select c.title into v_title
  from public.communities c
  where c.id = p_id
  for update;

  if not found then
    raise exception 'Сообщество не найдено' using errcode = 'TX006';
  end if;

  -- Physical deletion; votes, favorites and click events cascade via FK.
  delete from public.communities where id = p_id;

  insert into public.audit_log(actor_tid, action, target, details)
  values (
    p_actor,
    'community_permanent_delete',
    'community:' || p_id,
    jsonb_build_object('title', v_title, 'permanent', true)
  );
end;
$function$;

create or replace function public.tx_admin_restore(p_actor bigint, p_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if not coalesce(
    (
      select p.role in ('master_admin', 'admin', 'moderator')
             and not p.banned
      from public.profiles p
      where p.tid = p_actor
    ),
    false
  ) then
    raise exception 'Недостаточно прав' using errcode = 'TX403';
  end if;

  raise exception 'Удалённое сообщество нельзя восстановить. Подайте новую заявку на модерацию.'
    using errcode = 'TX006';
end;
$function$;

