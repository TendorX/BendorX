-- Serialize staff authorization with concurrent role changes.
begin;

-- Replaces the production function bodies without changing their signatures or grants.
-- The actor profile row is locked before any report/community/revision row is locked.

CREATE OR REPLACE FUNCTION public.tx_admin_delete_with_reason(p_actor bigint, p_id bigint, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_actor_tid bigint;
  v_community public.communities%rowtype;
begin
  select p.tid into v_actor_tid
  from public.profiles p
  where p.tid = p_actor
    and p.role in ('master_admin','admin','moderator')
    and not p.banned
  for update;
  if not found then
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

CREATE OR REPLACE FUNCTION public.tx_admin_freeze_with_reason(p_actor bigint, p_id bigint, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_actor_tid bigint;
  v_community public.communities%rowtype;
begin
  select p.tid into v_actor_tid
  from public.profiles p
  where p.tid = p_actor
    and p.role in ('master_admin','admin','moderator')
    and not p.banned
  for update;
  if not found then
    raise exception 'Недостаточно прав' using errcode = 'TX403';
  end if;
  if length(btrim(coalesce(p_reason,''))) < 3 then
    raise exception 'Укажи причину заморозки (минимум 3 символа)' using errcode = 'TX004';
  end if;
  select * into v_community from public.communities
   where id = p_id and status = 'approved' and deleted_at is null for update;
  if not found then
    raise exception 'Опубликованное сообщество не найдено или уже заморожено' using errcode = 'TX006';
  end if;
  update public.communities
     set status = 'frozen',
         admin_action_at = now(),
         admin_action_by = p_actor,
         admin_action_reason = btrim(p_reason)
   where id = p_id;
  insert into public.audit_log(actor_tid, action, target, details)
  values (p_actor, 'community_frozen', 'community:'||p_id,
    jsonb_build_object('title',v_community.title,'username',v_community.username,'reason',btrim(p_reason)));
  return jsonb_build_object('id',p_id,'title',v_community.title,'avatar_path',v_community.avatar_path);
end;
$function$;

CREATE OR REPLACE FUNCTION public.tx_admin_purge_with_reason(p_actor bigint, p_id bigint, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_actor_tid bigint;
  v_community public.communities%rowtype;
begin
  select p.tid into v_actor_tid
  from public.profiles p
  where p.tid = p_actor
    and p.role in ('master_admin','admin','moderator')
    and not p.banned
  for update;
  if not found then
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

CREATE OR REPLACE FUNCTION public.tx_admin_restore_with_reason(p_actor bigint, p_id bigint, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_actor_tid bigint;
  v_community public.communities%rowtype;
begin
  select p.tid into v_actor_tid
  from public.profiles p
  where p.tid = p_actor
    and p.role in ('master_admin','admin','moderator')
    and not p.banned
  for update;
  if not found then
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

CREATE OR REPLACE FUNCTION public.tx_resolve_report(p_actor bigint, p_report_id bigint, p_status text, p_comment text DEFAULT NULL::text, p_action text DEFAULT 'none'::text, p_action_comment text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_report public.community_reports%rowtype;
  v_community public.communities%rowtype;
  v_actor public.profiles%rowtype;
  v_now timestamptz := now();
begin
  select * into v_actor from public.profiles
  where tid = p_actor
    and role in ('master_admin','admin','moderator')
    and not banned
  for update;
  if not found then
    raise exception 'Недостаточно прав для обработки жалоб' using errcode = 'TX403';
  end if;
  if p_status not in ('resolved','dismissed') then
    raise exception 'Некорректный статус жалобы' using errcode = 'TX004';
  end if;
  if coalesce(p_action,'none') not in ('none','freeze','delete') then
    raise exception 'Некорректное действие с сообществом' using errcode = 'TX004';
  end if;
  if p_status = 'dismissed' and coalesce(p_action,'none') <> 'none' then
    raise exception 'При отклонении жалобы нельзя менять сообщество' using errcode = 'TX004';
  end if;
  if coalesce(p_action,'none') in ('freeze','delete')
     and length(btrim(coalesce(p_action_comment,''))) < 3 then
    raise exception 'Укажи обоснование выбранного действия (минимум 3 символа)' using errcode = 'TX004';
  end if;

  select * into v_report from public.community_reports
   where id = p_report_id and status = 'pending' for update;
  if not found then
    raise exception 'Жалоба уже обработана или не найдена' using errcode = 'TX006';
  end if;
  select * into v_community from public.communities where id = v_report.community_id for update;
  if not found or v_community.deleted_at is not null then
    raise exception 'Сообщество по этой жалобе не найдено' using errcode = 'TX006';
  end if;

  if p_status = 'resolved' and coalesce(p_action,'none') = 'freeze' then
    if v_community.status <> 'approved' then
      raise exception 'Это сообщество нельзя заморозить в текущем статусе' using errcode = 'TX006';
    end if;
    update public.communities
       set status = 'frozen', admin_action_at = v_now,
           admin_action_by = p_actor, admin_action_reason = btrim(p_action_comment)
     where id = v_community.id;
    insert into public.audit_log(actor_tid, action, target, details)
    values (p_actor, 'community_frozen', 'community:'||v_community.id,
      jsonb_build_object('title',v_community.title,'username',v_community.username,
                         'reason',btrim(p_action_comment),'report_id',v_report.id));
  elsif p_status = 'resolved' and coalesce(p_action,'none') = 'delete' then
    update public.communities
       set status = 'deleted', deleted_at = v_now,
           admin_action_at = v_now, admin_action_by = p_actor,
           admin_action_reason = btrim(p_action_comment)
     where id = v_community.id;
    insert into public.audit_log(actor_tid, action, target, details)
    values (p_actor, 'community_archived', 'community:'||v_community.id,
      jsonb_build_object('title',v_community.title,'username',v_community.username,
                         'reason',btrim(p_action_comment),'permanent',false,'report_id',v_report.id));
  end if;

  update public.community_reports
     set status = p_status,
         review_comment = nullif(btrim(coalesce(p_comment,'')),''),
         resolved_at = v_now,
         resolved_by = p_actor
   where id = v_report.id;

  -- Keep the in-app notification in the same transaction as the moderation decision.
  -- If notification insertion fails, the report resolution and community action roll back too.
  insert into public.notifications (tid, title, body)
  values (
    v_report.reporter_tid,
    case when p_status = 'resolved' then 'Жалоба принята' else 'Жалоба отклонена' end,
    'Ваша жалоба №' || v_report.id || ' на сообщество «' || coalesce(nullif(v_community.title, ''), 'Сообщество') || '» рассмотрена. ' ||
    'Решение: ' || case when p_status = 'resolved' then 'жалоба принята' else 'жалоба отклонена' end || '.' ||
    case when p_status = 'resolved' then
      ' Действие: ' || case coalesce(p_action, 'none')
        when 'freeze' then 'Сообщество временно заморожено и скрыто из каталога'
        when 'delete' then 'Сообщество перемещено в архив удалённых. Администратор сможет его восстановить'
        else 'Сообщество оставлено без изменений'
      end || '.'
      else '' end ||
    case when nullif(btrim(coalesce(p_action_comment, '')), '') is not null
      then ' Обоснование действия: ' || btrim(p_action_comment) else '' end ||
    case when nullif(btrim(coalesce(p_comment, '')), '') is not null
      then ' Комментарий модератора: ' || btrim(p_comment) else '' end
  );

  return jsonb_build_object(
    'id',v_report.id,'community_id',v_report.community_id,'reporter_tid',v_report.reporter_tid,
    'category',v_report.category,'review_comment',nullif(btrim(coalesce(p_comment,'')),''),
    'resolved_at',v_now,'resolved_by',p_actor,
    'community_title',v_community.title,'username',v_community.username,'link',v_community.link,
    'avatar_path',v_community.avatar_path,'action',coalesce(p_action,'none'),
    'action_comment',nullif(btrim(coalesce(p_action_comment,'')),''),
    'actor_name',v_actor.name,'actor_username',v_actor.username,'actor_role',v_actor.role
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.tx_review_community_edit(p_actor bigint, p_revision_id bigint, p_status text, p_reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_actor_tid bigint;
  v_revision public.community_edit_revisions%rowtype;
  v_community public.communities%rowtype;
begin
  select p.tid into v_actor_tid
  from public.profiles p
  where p.tid = p_actor
    and p.role in ('master_admin','admin','moderator')
    and not p.banned
  for update;
  if not found then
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

commit;
