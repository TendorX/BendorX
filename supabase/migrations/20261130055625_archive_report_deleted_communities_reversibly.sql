create or replace function public.tx_resolve_report(
  p_actor bigint,
  p_report_id bigint,
  p_status text,
  p_comment text default null,
  p_action text default 'none',
  p_action_comment text default null
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_report public.community_reports%rowtype;
  v_community public.communities%rowtype;
  v_actor public.profiles%rowtype;
  v_now timestamptz := now();
begin
  select * into v_actor from public.profiles where tid = p_actor;
  if not found or v_actor.role not in ('master_admin','admin','moderator') or v_actor.banned then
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
