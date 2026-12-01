
alter table public.communities
  add column if not exists website_url text;

alter table public.communities
  add constraint communities_website_url_https_check
  check (website_url is null or (website_url ~ '^https://[^[:space:]]+$' and char_length(website_url) <= 500))
  not valid;

alter table public.communities validate constraint communities_website_url_https_check;

create or replace function public.tx_owner_community_edit_detail(p_tid bigint, p_community_id bigint)
returns jsonb
language plpgsql
stable security definer
set search_path to ''
as $function$
declare
  v_community public.communities%rowtype;
begin
  select * into v_community
  from public.communities
  where id = p_community_id
    and owner_tid = p_tid
    and deleted_at is null;
  if not found then
    raise exception 'Сообщество не найдено или у вас нет прав на редактирование' using errcode = 'TX403';
  end if;

  return jsonb_build_object(
    'id', v_community.id,
    'title', v_community.title,
    'username', v_community.username,
    'description', v_community.description,
    'kind', v_community.kind,
    'category_ids', coalesce(nullif(v_community.category_ids, '{}'::integer[]), array[v_community.category_id]),
    'tags', v_community.tags,
    'avatar_path', v_community.avatar_path,
    'card_theme', v_community.card_theme,
    'card_frame', v_community.card_frame,
    'card_emoji', v_community.card_emoji,
    'website_url', v_community.website_url,
    'status', v_community.status
  );
end;
$function$;

create or replace function public.tx_submit_community_edit(p_tid bigint, p_community_id bigint, p_payload jsonb)
returns bigint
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
  v_website_url text;
  v_categories integer[];
  v_revision_id bigint;
begin
  if coalesce((select p.banned from public.profiles p where p.tid = p_tid), true) then
    raise exception 'Аккаунт ограничен' using errcode = 'TX001';
  end if;
  select * into v_community from public.communities
  where id = p_community_id and owner_tid = p_tid and deleted_at is null for update;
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
  v_website_url := case when p_payload ? 'website_url' then nullif(btrim(p_payload->>'website_url'), '') else v_community.website_url end;
  if char_length(v_title) < 2 or char_length(v_title) > 80 then
    raise exception 'Название должно содержать от 2 до 80 символов' using errcode = 'TX004';
  end if;
  if char_length(v_description) > 500 then
    raise exception 'Описание слишком длинное' using errcode = 'TX004';
  end if;
  if v_kind not in ('channel','group','supergroup') then
    raise exception 'Неверный тип сообщества' using errcode = 'TX004';
  end if;
  if v_website_url is not null and (char_length(v_website_url) > 500 or v_website_url !~ '^https://[^[:space:]]+$') then
    raise exception 'Укажите корректную ссылку на сайт (HTTPS)' using errcode = 'TX004';
  end if;
  if v_avatar is not null and v_avatar <> v_community.avatar_path
     and v_avatar !~ ('^a/' || p_tid::text || '/[0-9a-f-]{36}[.]jpg$') then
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
    'category_ids',to_jsonb(v_categories),'avatar_path',v_avatar,
    'website_url',v_website_url
  ))
  returning id into v_revision_id;
  insert into public.audit_log(actor_tid, action, target, details)
  values (p_tid,'community_edit_submit','community:' || p_community_id,jsonb_build_object('revision_id',v_revision_id));
  return v_revision_id;
end;
$function$;

create or replace function public.tx_review_community_edit(p_actor bigint, p_revision_id bigint, p_status text, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_revision public.community_edit_revisions%rowtype;
  v_community public.communities%rowtype;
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
    update public.communities
    set title = v_revision.payload->>'title',
        description = v_revision.payload->>'description',
        kind = v_revision.payload->>'kind',
        category_ids = array(
          select item.value::integer
          from jsonb_array_elements_text(v_revision.payload->'category_ids') as item(value)
          order by item.value::integer
        ),
        category_id = (
          select min(item.value::integer)
          from jsonb_array_elements_text(v_revision.payload->'category_ids') as item(value)
        ),
        avatar_path = nullif(v_revision.payload->>'avatar_path',''),
        website_url = nullif(v_revision.payload->>'website_url','')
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

create or replace function public.tx_community_website(p_community_id bigint)
returns text
language sql
stable
security definer
set search_path to ''
as $function$
  select c.website_url
  from public.communities c
  where c.id = p_community_id
    and c.status = 'approved'
    and c.deleted_at is null
  limit 1;
$function$;

revoke all on function public.tx_community_website(bigint) from public;
grant execute on function public.tx_community_website(bigint) to anon, authenticated, service_role;
