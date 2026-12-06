begin;

-- Revalidate pending edit payloads inside the approval transaction.
create or replace function public.tx_review_community_edit(p_actor bigint, p_revision_id bigint, p_status text, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_revision public.community_edit_revisions%rowtype;
  v_community public.communities%rowtype;
  v_kind text;
  v_category_ids integer[];
  v_category_count integer;
  v_distinct_category_count integer;
  v_valid_category_count integer;
begin
  if not coalesce((
    select p.role in ('master_admin','admin','moderator') and not p.banned
    from public.profiles p where p.tid = p_actor
  ), false) then
    raise exception 'Недостаточно прав' using errcode = 'TX403';
  end if;
  if p_status not in ('approved','rejected') then
    raise exception 'Неверный статус решения' using errcode = 'TX004';
  end if;
  if p_status = 'rejected' and char_length(btrim(coalesce(p_reason,''))) < 3 then
    raise exception 'Укажите причину отклонения' using errcode = 'TX005';
  end if;
  select * into v_revision from public.community_edit_revisions
  where id = p_revision_id and status = 'pending' for update;
  if not found then
    raise exception 'Изменение уже обработано или не найдено' using errcode = 'TX006';
  end if;
  select * into v_community from public.communities
  where id = v_revision.community_id and owner_tid = v_revision.owner_tid and deleted_at is null
  for update;
  if not found then
    raise exception 'Исходное сообщество не найдено' using errcode = 'TX006';
  end if;
  if p_status = 'approved' then
    v_kind := v_revision.payload->>'kind';
    if v_kind is null or v_kind not in ('channel', 'group', 'supergroup', 'bot') then
      raise exception 'Редакция содержит неподдерживаемый тип сообщества' using errcode = 'TX007';
    end if;

    if jsonb_typeof(v_revision.payload->'category_ids') is distinct from 'array' then
      raise exception 'Редакция содержит некорректный набор категорий' using errcode = 'TX007';
    end if;
    if jsonb_array_length(v_revision.payload->'category_ids') not between 1 and 3 then
      raise exception 'Редакция содержит некорректный набор категорий' using errcode = 'TX007';
    end if;

    if exists (
      select 1
      from jsonb_array_elements(v_revision.payload->'category_ids') as item(value)
      where jsonb_typeof(item.value) <> 'number'
         or case
              when item.value #>> '{}' ~ '^[1-9][0-9]{0,9}
  update public.community_edit_revisions
  set status = p_status,
      reject_reason = case when p_status = 'rejected' then left(btrim(p_reason),300) else null end,
      reviewed_at = now(),
      reviewed_by = p_actor
  where id = p_revision_id;
  insert into public.audit_log(actor_tid, action, target, details)
  values (p_actor, 'community_edit_review', 'community:' || v_community.id,
          jsonb_build_object('revision_id',p_revision_id,'status',p_status,'reason',p_reason));
  insert into public.notifications(tid,title,body)
  values (
    v_revision.owner_tid,
    case when p_status = 'approved' then 'Изменения профиля одобрены' else 'Изменения профиля отклонены' end,
    case when p_status = 'approved' then 'Новый профиль сообщества опубликован.'
      else 'Причина: ' || left(btrim(coalesce(p_reason,'не указана')),300) end
  );
  return jsonb_build_object('community_id',v_community.id,'owner_tid',v_revision.owner_tid,
    'status',p_status,'title',case when p_status='approved' then v_revision.payload->>'title' else v_community.title end);
end;
$function$;
                then (item.value #>> '{}')::numeric > 2147483647
              else true
            end
    ) then
      raise exception 'Редакция содержит некорректный набор категорий' using errcode = 'TX007';
    end if;

    select count(*)::integer, count(distinct item.value::integer)::integer
    into v_category_count, v_distinct_category_count
    from jsonb_array_elements_text(v_revision.payload->'category_ids') as item(value);

    if v_category_count <> v_distinct_category_count then
      raise exception 'Редакция содержит повторяющиеся категории' using errcode = 'TX007';
    end if;

    select array_agg(item.value::integer order by item.value::integer)
    into v_category_ids
    from jsonb_array_elements_text(v_revision.payload->'category_ids') as item(value);

    -- Lock category rows so their active flag and kind prefix cannot change
    -- between validation and the community update in this transaction.
    perform 1
    from public.categories c
    where c.id = any(v_category_ids)
    for share;

    select count(*)::integer
    into v_valid_category_count
    from public.categories c
    where c.id = any(v_category_ids)
      and c.active
      and (
        (v_kind = 'bot' and c.slug like 'bot-%')
        or (v_kind <> 'bot' and c.slug not like 'bot-%')
      );

    if v_valid_category_count <> cardinality(v_category_ids) then
      raise exception 'Категории редакции неактивны или не соответствуют типу сообщества' using errcode = 'TX008';
    end if;

    update public.communities
    set title = v_revision.payload->>'title',
        description = v_revision.payload->>'description',
        kind = v_kind,
        category_ids = v_category_ids,
        category_id = v_category_ids[1],
        avatar_path = nullif(v_revision.payload->>'avatar_path',''),
        website_url = case when v_revision.payload ? 'website_url'
          then nullif(v_revision.payload->>'website_url','')
          else v_community.website_url end
    where id = v_community.id;
  end if;
  update public.community_edit_revisions
  set status = p_status,
      reject_reason = case when p_status = 'rejected' then left(btrim(p_reason),300) else null end,
      reviewed_at = now(),
      reviewed_by = p_actor
  where id = p_revision_id;
  insert into public.audit_log(actor_tid, action, target, details)
  values (p_actor, 'community_edit_review', 'community:' || v_community.id,
          jsonb_build_object('revision_id',p_revision_id,'status',p_status,'reason',p_reason));
  insert into public.notifications(tid,title,body)
  values (
    v_revision.owner_tid,
    case when p_status = 'approved' then 'Изменения профиля одобрены' else 'Изменения профиля отклонены' end,
    case when p_status = 'approved' then 'Новый профиль сообщества опубликован.'
      else 'Причина: ' || left(btrim(coalesce(p_reason,'не указана')),300) end
  );
  return jsonb_build_object('community_id',v_community.id,'owner_tid',v_revision.owner_tid,
    'status',p_status,'title',case when p_status='approved' then v_revision.payload->>'title' else v_community.title end);
end;
$function$;

notify pgrst, 'reload schema';

commit;
