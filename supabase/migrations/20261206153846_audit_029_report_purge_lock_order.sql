-- Normalize lock order for report resolution and permanent community purge.
-- Keep the existing RPC signature, authorization lock, behavior, and ACL.
begin;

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
  v_report_community_id bigint;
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

  -- Read the report's community without locking the report row.
  -- The shared lock order with permanent purge is community -> report.
  select r.community_id into v_report_community_id
  from public.community_reports r
  where r.id = p_report_id and r.status = 'pending';
  if not found then
    raise exception 'Жалоба уже обработана или не найдена' using errcode = 'TX006';
  end if;

  select * into v_community
  from public.communities
  where id = v_report_community_id and deleted_at is null
  for update;
  if not found then
    raise exception 'Сообщество по этой жалобе не найдено' using errcode = 'TX006';
  end if;

  -- Re-check after acquiring the community lock: another transaction may
  -- have resolved or purged this report while this transaction was waiting.
  select * into v_report
  from public.community_reports
  where id = p_report_id
    and community_id = v_community.id
    and status = 'pending'
  for update;
  if not found then
    raise exception 'Жалоба уже обработана или не найдена' using errcode = 'TX006';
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

commit;
