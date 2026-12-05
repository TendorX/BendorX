-- Prevent an administrator's direct profile edit from being overwritten by an older
-- full-snapshot owner revision that is still waiting for moderation.
begin;

create or replace function public.tx_admin_edit_community(
  p_actor bigint,
  p_community_id bigint,
  p_title text,
  p_description text,
  p_kind text,
  p_categories integer[],
  p_avatar_path text,
  p_avatar_provided boolean,
  p_website_url text,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor public.profiles%rowtype;
  v_community public.communities%rowtype;
  v_avatar_path text;
  v_changed_fields text[] := array[]::text[];
  v_updated public.communities%rowtype;
begin
  -- Lock the actor first: role changes and this action now serialize.
  select * into v_actor
  from public.profiles
  where tid = p_actor
    and role in ('master_admin', 'admin', 'moderator')
    and not banned
  for update;

  if not found then
    raise exception 'Недостаточно прав' using errcode = 'TX403';
  end if;

  if length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Укажи причину административного изменения.' using errcode = 'TX004';
  end if;
  if char_length(coalesce(p_title, '')) < 2 or char_length(p_title) > 80 then
    raise exception 'Название должно содержать от 2 до 80 символов.' using errcode = 'TX004';
  end if;
  if char_length(coalesce(p_description, '')) > 500 then
    raise exception 'Описание слишком длинное.' using errcode = 'TX004';
  end if;
  if p_kind not in ('channel', 'group', 'supergroup', 'bot') then
    raise exception 'Некорректный тип сообщества.' using errcode = 'TX004';
  end if;
  if coalesce(cardinality(p_categories), 0) < 1 or cardinality(p_categories) > 3
     or array_position(p_categories, null) is not null then
    raise exception 'Выбери от 1 до 3 категорий.' using errcode = 'TX005';
  end if;
  if (select count(distinct selected.id) from unnest(p_categories) selected(id))
     <> cardinality(p_categories) then
    raise exception 'Категории должны быть уникальными.' using errcode = 'TX005';
  end if;
  if exists (
    select 1
    from unnest(p_categories) selected(id)
    left join public.categories c on c.id = selected.id and c.active
    where c.id is null
  ) then
    raise exception 'Выбрана недействующая категория.' using errcode = 'TX005';
  end if;
  if p_website_url is not null and (
    char_length(p_website_url) > 500
    or p_website_url !~ '^https://[^[:space:]]+$'
  ) then
    raise exception 'Укажите корректную HTTPS-ссылку на сайт.' using errcode = 'TX004';
  end if;

  select * into v_community
  from public.communities
  where id = p_community_id
  for update;

  if not found then
    raise exception 'Сообщество не найдено.' using errcode = 'TX410';
  end if;
  if v_community.deleted_at is not null or v_community.status = 'deleted' then
    raise exception 'Сначала восстанови сообщество из архива.' using errcode = 'TX004';
  end if;

  -- Owner submissions store a complete profile snapshot. Do not let a direct
  -- admin edit race with that snapshot and later be overwritten on approval.
  -- Both submission and admin-edit RPCs lock the community row before this check.
  if exists (
    select 1
    from public.community_edit_revisions r
    where r.community_id = v_community.id
      and r.status = 'pending'
  ) then
    raise exception 'По сообществу уже есть ожидающая заявка на редактирование. Сначала дождитесь решения модерации.'
      using errcode = 'TX409';
  end if;

  v_avatar_path := case when coalesce(p_avatar_provided, false)
    then nullif(btrim(coalesce(p_avatar_path, '')), '')
    else v_community.avatar_path
  end;

  if v_avatar_path is not null and v_avatar_path is distinct from v_community.avatar_path
     and v_avatar_path !~* ('^a/' || p_actor::text || '/[0-9a-f-]{36}[.]jpg$') then
    raise exception 'Некорректный путь фотографии.' using errcode = 'TX004';
  end if;

  if v_community.title is distinct from p_title then
    v_changed_fields := array_append(v_changed_fields, 'title');
  end if;
  if v_community.description is distinct from p_description then
    v_changed_fields := array_append(v_changed_fields, 'description');
  end if;
  if v_community.kind is distinct from p_kind then
    v_changed_fields := array_append(v_changed_fields, 'kind');
  end if;
  if v_community.category_id is distinct from p_categories[1] then
    v_changed_fields := array_append(v_changed_fields, 'category_id');
  end if;
  if v_community.category_ids is distinct from p_categories then
    v_changed_fields := array_append(v_changed_fields, 'category_ids');
  end if;
  if v_community.avatar_path is distinct from v_avatar_path then
    v_changed_fields := array_append(v_changed_fields, 'avatar_path');
  end if;
  if v_community.website_url is distinct from p_website_url then
    v_changed_fields := array_append(v_changed_fields, 'website_url');
  end if;

  if cardinality(v_changed_fields) = 0 then
    raise exception 'Введённые данные совпадают с текущими. Ничего не изменено, отчёт не отправлен.'
      using errcode = 'TX409';
  end if;

  update public.communities
  set title = p_title,
      description = p_description,
      kind = p_kind,
      category_id = p_categories[1],
      category_ids = p_categories,
      avatar_path = v_avatar_path,
      website_url = p_website_url
  where id = p_community_id
  returning * into v_updated;

  -- Audit failure aborts the profile update as part of this same transaction.
  insert into public.audit_log(actor_tid, action, target, details)
  values (
    p_actor,
    'community_admin_edit',
    'community:' || p_community_id,
    jsonb_build_object(
      'title', p_title,
      'reason', btrim(p_reason),
      'changed_fields', to_jsonb(v_changed_fields)
    )
  );

  return jsonb_build_object(
    'id', v_updated.id,
    'title', v_updated.title,
    'description', v_updated.description,
    'kind', v_updated.kind,
    'category_id', v_updated.category_id,
    'category_ids', v_updated.category_ids,
    'avatar_path', v_updated.avatar_path,
    'website_url', v_updated.website_url,
    'community_username', v_community.username,
    'community_link', v_community.link,
    'changed_fields', to_jsonb(v_changed_fields),
    'actor_name', v_actor.name,
    'actor_username', v_actor.username,
    'actor_role', v_actor.role
  );
end;
$function$;

revoke all on function public.tx_admin_edit_community(
  bigint, bigint, text, text, text, integer[], text, boolean, text, text
) from public, anon, authenticated;
grant execute on function public.tx_admin_edit_community(
  bigint, bigint, text, text, text, integer[], text, boolean, text, text
) to service_role;

notify pgrst, 'reload schema';
commit;
