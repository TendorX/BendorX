-- Serialize role-based direct approval with concurrent staff-role changes.
-- Keep the existing submission validation, archive policy, inserts and return contract intact.
CREATE OR REPLACE FUNCTION public.tx_submit_multi(p_tid bigint, p_username text, p_title text, p_desc text, p_cats integer[], p_tags text[], p_kind text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  u text;
  v bigint;
  cats integer[];
  v_status text;
  v_profile public.profiles%rowtype;
begin
  -- Serialize auto-approval eligibility with concurrent staff-role changes.
  select * into v_profile
  from public.profiles
  where tid = p_tid
  for update;

  if not found or coalesce(v_profile.banned, true) then
    raise exception 'Аккаунт ограничен' using errcode = 'TX001';
  end if;

  v_status := case
    when v_profile.role in ('master_admin', 'admin') then 'approved'
    else 'pending'
  end;

  u := lower(regexp_replace(coalesce(p_username, ''), '^@', ''));
  if u !~ '^[a-z0-9_]{4,32}$' then
    raise exception 'Ссылка неверная' using errcode = 'TX002';
  end if;

  -- Архивированные сообщества продолжают резервировать username.
  -- Повторная подача станет возможна только после окончательного удаления из архива.
  if exists (select 1 from public.communities where lower(username) = u) then
    raise exception 'Сообщество уже добавлено или находится в архиве. Обратитесь к администратору.' using errcode = 'TX003';
  end if;

  if char_length(coalesce(p_title, '')) < 2 or char_length(p_title) > 80 then
    raise exception 'Название: 2–80 символов' using errcode = 'TX004';
  end if;

  if coalesce(cardinality(p_cats), 0) < 1 or cardinality(p_cats) > 3 then
    raise exception 'Выберите от 1 до 3 категорий' using errcode = 'TX005';
  end if;

  if exists (
    select 1 from unnest(p_cats) selected(id)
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
