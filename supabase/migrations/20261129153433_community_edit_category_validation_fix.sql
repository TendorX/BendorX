
create or replace function public.tx_submit_community_edit(
  p_tid bigint,
  p_community_id bigint,
  p_payload jsonb
) returns bigint
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_community public.communities%rowtype;
  v_title text;
  v_description text;
  v_kind text;
  v_avatar text;
  v_categories integer[];
  v_revision_id bigint;
begin
  if coalesce((select p.banned from public.profiles p where p.tid = p_tid), true) then
    raise exception 'Аккаунт ограничен' using errcode = 'TX001';
  end if;
  select * into v_community
  from public.communities
  where id = p_community_id and owner_tid = p_tid and deleted_at is null
  for update;
  if not found then
    raise exception 'Сообщество не найдено или у вас нет прав на его редактирование' using errcode = 'TX403';
  end if;
  if v_community.status <> 'approved' then
    raise exception 'Редактировать можно только опубликованное сообщество' using errcode = 'TX004';
  end if;
  if exists (select 1 from public.community_edit_revisions r where r.community_id = p_community_id and r.status = 'pending') then
    raise exception 'Изменения этого сообщества уже ожидают модерации. Дождитесь решения.' using errcode = 'TX409';
  end if;
  v_title := btrim(coalesce(p_payload->>'title', v_community.title));
  v_description := coalesce(p_payload->>'description', v_community.description);
  v_kind := coalesce(p_payload->>'kind', v_community.kind);
  v_avatar := case when p_payload ? 'avatar_path' then nullif(p_payload->>'avatar_path', '') else v_community.avatar_path end;
  if char_length(v_title) < 2 or char_length(v_title) > 80 then
    raise exception 'Название должно содержать от 2 до 80 символов' using errcode = 'TX004';
  end if;
  if char_length(v_description) > 500 then
    raise exception 'Описание слишком длинное' using errcode = 'TX004';
  end if;
  if v_kind not in ('channel','group','supergroup') then
    raise exception 'Неверный тип сообщества' using errcode = 'TX004';
  end if;
  if v_avatar is not null and v_avatar <> v_community.avatar_path
     and v_avatar !~ ('^a/' || p_tid::text || '/[0-9a-f-]{36}\.jpg$') then
    raise exception 'Некорректное изображение' using errcode = 'TX004';
  end if;
  if jsonb_typeof(p_payload->'category_ids') is distinct from 'array' then
    raise exception 'Выбери от 1 до 3 категорий' using errcode = 'TX005';
  end if;
  if exists (select 1 from jsonb_array_elements_text(p_payload->'category_ids') as x(value) where x.value !~ '^[0-9]+$') then
    raise exception 'Выбрана некорректная категория' using errcode = 'TX005';
  end if;
  select array_agg(distinct x.value::integer order by x.value::integer)
  into v_categories
  from jsonb_array_elements_text(p_payload->'category_ids') as x(value);
  if coalesce(cardinality(v_categories),0) < 1 or cardinality(v_categories) > 3 then
    raise exception 'Выбери от 1 до 3 категорий' using errcode = 'TX005';
  end if;
  if exists (
    select 1 from unnest(v_categories) selected(id)
    left join public.categories c on c.id = selected.id and c.active
    where c.id is null
  ) then
    raise exception 'Выбрана недействующая категория' using errcode = 'TX005';
  end if;
  insert into public.community_edit_revisions(community_id, owner_tid, payload)
  values (p_community_id, p_tid, jsonb_build_object(
    'title',v_title,'description',v_description,'kind',v_kind,
    'category_ids',to_jsonb(v_categories),'avatar_path',v_avatar
  ))
  returning id into v_revision_id;
  insert into public.audit_log(actor_tid, action, target, details)
  values (p_tid,'community_edit_submit','community:' || p_community_id,jsonb_build_object('revision_id',v_revision_id));
  return v_revision_id;
end;
$function$;
