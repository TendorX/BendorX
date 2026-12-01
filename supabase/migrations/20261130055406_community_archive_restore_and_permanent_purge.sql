
drop index if exists public.communities_username_uq;
create unique index communities_username_uq
  on public.communities (lower(username))
  where deleted_at is null;

create or replace function public.tx_submit_multi(
  p_tid bigint,
  p_username text,
  p_title text,
  p_desc text,
  p_cats integer[],
  p_tags text[],
  p_kind text
)
returns bigint
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  u text;
  v bigint;
  cats integer[];
  v_status text;
begin
  if coalesce((select banned from public.profiles where tid = p_tid), true) then
    raise exception 'Аккаунт ограничен' using errcode = 'TX001';
  end if;

  v_status := case
    when exists (
      select 1 from public.profiles
      where tid = p_tid and role in ('master_admin', 'admin') and not coalesce(banned, true)
    ) then 'approved'
    else 'pending'
  end;

  u := lower(regexp_replace(coalesce(p_username, ''), '^@', ''));
  if u !~ '^[a-z0-9_]{4,32}$' then
    raise exception 'Ссылка неверная' using errcode = 'TX002';
  end if;

  if exists (
    select 1 from public.communities
    where lower(username) = u and deleted_at is null
  ) then
    raise exception 'Сообщество уже добавлено' using errcode = 'TX003';
  end if;

  if char_length(coalesce(p_title, '')) < 2 or char_length(p_title) > 80 then
    raise exception 'Название: 2–80 символов' using errcode = 'TX004';
  end if;

  if coalesce(cardinality(p_cats), 0) < 1 or cardinality(p_cats) > 3 then
    raise exception 'Выберите от 1 до 3 категорий' using errcode = 'TX005';
  end if;

  if exists (
    select 1
    from unnest(p_cats) selected(id)
    left join public.categories c on c.id = selected.id and c.active
    where c.id is null
  ) then
    raise exception 'Выбрана недействующая категория' using errcode = 'TX005';
  end if;

  select array_agg(distinct selected.id order by selected.id)
  into cats
  from unnest(p_cats) selected(id);

  if cardinality(cats) < 1 or cardinality(cats) > 3 then
    raise exception 'Выберите от 1 до 3 категорий' using errcode = 'TX005';
  end if;

  if p_kind not in ('group', 'supergroup', 'channel') then
    p_kind := 'group';
  end if;

  insert into public.communities(
    owner_tid, username, link, title, description, kind,
    category_id, category_ids, tags, status, approved_at
  )
  values (
    p_tid, u, 'https://t.me/' || u, trim(p_title),
    left(coalesce(p_desc, ''), 500), p_kind,
    cats[1], cats, coalesce(p_tags, '{}'),
    v_status,
    case when v_status = 'approved' then now() else null end
  )
  returning id into v;

  insert into public.audit_log(actor_tid, action, target, details)
  values (
    p_tid,
    case when v_status = 'approved' then 'admin_submit_approved' else 'submit' end,
    'community:' || v,
    jsonb_build_object('status', v_status)
  );

  return v;
end;
$function$;

create or replace function public.tx_admin_delete_with_reason(
  p_actor bigint,
  p_id bigint,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_community public.communities%rowtype;
begin
  if not coalesce((
    select p.role in ('master_admin','admin','moderator') and not p.banned
    from public.profiles p where p.tid = p_actor
  ), false) then
    raise exception 'Недостаточно прав' using errcode = 'TX403';
  end if;
  if length(btrim(coalesce(p_reason,''))) < 3 then
    raise exception 'Укажи причину удаления (минимум 3 символа)' using errcode = 'TX004';
  end if;

  select * into v_community
  from public.communities
  where id = p_id and deleted_at is null
  for update;
  if not found then
    raise exception 'Сообщество уже находится в архиве' using errcode = 'TX006';
  end if;

  update public.communities
     set status = 'deleted',
         deleted_at = now(),
         admin_action_at = now(),
         admin_action_by = p_actor,
         admin_action_reason = btrim(p_reason)
   where id = p_id;

  insert into public.audit_log(actor_tid, action, target, details)
  values (p_actor, 'community_archived', 'community:'||p_id,
    jsonb_build_object(
      'title',v_community.title,
      'username',v_community.username,
      'reason',btrim(p_reason),
      'permanent',false
    ));

  return jsonb_build_object('id',p_id,'title',v_community.title,'avatar_path',v_community.avatar_path);
end;
$function$;

create or replace function public.tx_admin_restore_with_reason(
  p_actor bigint,
  p_id bigint,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_community public.communities%rowtype;
begin
  if not coalesce((
    select p.role in ('master_admin','admin','moderator') and not p.banned
    from public.profiles p where p.tid = p_actor
  ), false) then
    raise exception 'Недостаточно прав' using errcode = 'TX403';
  end if;
  if length(btrim(coalesce(p_reason,''))) < 3 then
    raise exception 'Укажи причину восстановления (минимум 3 символа)' using errcode = 'TX004';
  end if;

  select * into v_community
  from public.communities
  where id = p_id and (status = 'frozen' or deleted_at is not null)
  for update;
  if not found then
    raise exception 'Сообщество не найдено в замороженных или удалённых' using errcode = 'TX006';
  end if;

  if exists (
    select 1 from public.communities c
    where lower(c.username) = lower(v_community.username)
      and c.deleted_at is null
      and c.id <> p_id
  ) then
    raise exception 'Нельзя восстановить: это имя уже занято другим активным сообществом. Сначала освободите имя.' using errcode = 'TX003';
  end if;

  update public.communities
     set status = 'approved',
         deleted_at = null,
         admin_action_at = now(),
         admin_action_by = p_actor,
         admin_action_reason = btrim(p_reason)
   where id = p_id;

  insert into public.audit_log(actor_tid, action, target, details)
  values (p_actor, 'community_restored', 'community:'||p_id,
    jsonb_build_object(
      'title',v_community.title,
      'username',v_community.username,
      'was_deleted',v_community.deleted_at is not null,
      'reason',btrim(p_reason)
    ));

  return jsonb_build_object('id',p_id,'title',v_community.title);
end;
$function$;

create or replace function public.tx_admin_purge_with_reason(
  p_actor bigint,
  p_id bigint,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_community public.communities%rowtype;
begin
  if not coalesce((
    select p.role in ('master_admin','admin','moderator') and not p.banned
    from public.profiles p where p.tid = p_actor
  ), false) then
    raise exception 'Недостаточно прав' using errcode = 'TX403';
  end if;
  if length(btrim(coalesce(p_reason,''))) < 3 then
    raise exception 'Укажи причину окончательного удаления (минимум 3 символа)' using errcode = 'TX004';
  end if;

  select * into v_community
  from public.communities
  where id = p_id and deleted_at is not null
  for update;
  if not found then
    raise exception 'Сообщество не найдено в архиве удалённых' using errcode = 'TX006';
  end if;

  insert into public.audit_log(actor_tid, action, target, details)
  values (p_actor, 'community_permanently_purged', 'community:'||p_id,
    jsonb_build_object(
      'title',v_community.title,
      'username',v_community.username,
      'reason',btrim(p_reason),
      'permanent',true
    ));

  delete from public.communities where id = p_id;

  return jsonb_build_object(
    'id',p_id,
    'title',v_community.title,
    'username',v_community.username,
    'avatar_path',v_community.avatar_path
  );
end;
$function$;
