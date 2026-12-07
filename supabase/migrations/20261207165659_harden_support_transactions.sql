-- Support write operations are serialized and committed atomically.
-- Message history and ticket queues are fetched independently with bounded pagination.

create or replace function public.tx_support_create(p_tid bigint, p_subject text, p_category text, p_message text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_profile public.profiles%rowtype;
  v_open_count integer;
  v_ticket public.support_tickets%rowtype;
  v_message public.support_messages%rowtype;
begin
  select * into v_profile from public.profiles where tid = p_tid for update;
  if not found or v_profile.banned then
    raise exception 'Профиль пользователя не найден или доступ ограничен' using errcode = 'TX403';
  end if;
  if char_length(coalesce(p_subject,'')) not between 4 and 120
     or p_category not in ('account','community','payments','technical','other')
     or char_length(coalesce(p_message,'')) not between 10 and 4000 then
    raise exception 'Некорректные данные обращения' using errcode = 'TX004';
  end if;
  select count(*)::integer into v_open_count from public.support_tickets
   where user_tid=p_tid and status in ('open','in_progress','waiting_user');
  if v_open_count >= 5 then
    raise exception 'У тебя уже есть 5 незакрытых обращений. Продолжи переписку в одном из них.' using errcode = 'TX429';
  end if;
  insert into public.support_tickets(user_tid,subject,category) values(p_tid,p_subject,p_category) returning * into v_ticket;
  insert into public.support_messages(ticket_id,sender_tid,sender_role,body)
    values(v_ticket.id,p_tid,'user',p_message) returning * into v_message;
  return jsonb_build_object(
    'ticket',jsonb_build_object('id',v_ticket.id,'subject',v_ticket.subject,'category',v_ticket.category,
      'status',v_ticket.status,'created_at',v_ticket.created_at,'updated_at',v_message.created_at),
    'message',jsonb_build_object('id',v_message.id,'sender_role','user','sender_name',v_profile.name,
      'body',v_message.body,'created_at',v_message.created_at)
  );
end; $$;

create or replace function public.tx_support_user_reply(p_tid bigint,p_ticket_id bigint,p_message text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_ticket public.support_tickets%rowtype;
  v_message public.support_messages%rowtype;
  v_last_message_at timestamptz;
  v_notify boolean;
  v_new_status text;
begin
  if char_length(coalesce(p_message,'')) not between 2 and 4000 then
    raise exception 'Некорректный текст сообщения' using errcode = 'TX004';
  end if;
  select * into v_ticket from public.support_tickets where id=p_ticket_id and user_tid=p_tid for update;
  if not found then raise exception 'Обращение не найдено' using errcode = 'TX410'; end if;
  select max(created_at) into v_last_message_at from public.support_messages where ticket_id=p_ticket_id;
  v_notify := v_last_message_at is null or now()-v_last_message_at >= interval '5 minutes';
  insert into public.support_messages(ticket_id,sender_tid,sender_role,body)
    values(p_ticket_id,p_tid,'user',p_message) returning * into v_message;
  v_new_status := case when v_ticket.status in ('waiting_user','resolved','closed') then 'open' else v_ticket.status end;
  update public.support_tickets set status=v_new_status,updated_at=v_message.created_at,closed_at=null where id=p_ticket_id;
  return jsonb_build_object('id',v_message.id,'created_at',v_message.created_at,'status',v_new_status,
    'should_notify_staff',v_notify);
end; $$;

create or replace function public.tx_support_admin_reply(p_tid bigint,p_ticket_id bigint,p_message text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_actor public.profiles%rowtype;
  v_ticket public.support_tickets%rowtype;
  v_message public.support_messages%rowtype;
  v_last_message_at timestamptz;
  v_notify boolean;
begin
  select * into v_actor from public.profiles where tid=p_tid and role in ('master_admin','admin','moderator') and not banned for update;
  if not found then raise exception 'Недостаточно прав' using errcode = 'TX403'; end if;
  if char_length(coalesce(p_message,'')) not between 2 and 4000 then
    raise exception 'Некорректный текст сообщения' using errcode = 'TX004';
  end if;
  select * into v_ticket from public.support_tickets where id=p_ticket_id for update;
  if not found then raise exception 'Обращение не найдено' using errcode = 'TX410'; end if;
  if v_ticket.status <> 'in_progress' then
    raise exception 'Сначала нажми «В работу», чтобы ответить пользователю' using errcode = 'TX409';
  end if;
  select max(created_at) into v_last_message_at from public.support_messages where ticket_id=p_ticket_id;
  v_notify := v_last_message_at is null or now()-v_last_message_at >= interval '5 minutes';
  insert into public.support_messages(ticket_id,sender_tid,sender_role,body)
    values(p_ticket_id,p_tid,'staff',p_message) returning * into v_message;
  update public.support_tickets set updated_at=v_message.created_at where id=p_ticket_id;
  if v_notify then
    insert into public.notifications(tid,title,body)
    values(v_ticket.user_tid,'Ответ техподдержки','В обращении №'||p_ticket_id||' появился новый ответ. Открой техподдержку, чтобы продолжить переписку.');
  end if;
  return jsonb_build_object('id',v_message.id,'created_at',v_message.created_at,'status','in_progress',
    'should_notify_user',v_notify,'sender_name',v_actor.name,'sender_role',v_actor.role);
end; $$;

create or replace function public.tx_support_admin_status(p_tid bigint,p_ticket_id bigint,p_status text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_actor public.profiles%rowtype;
  v_ticket public.support_tickets%rowtype;
  v_changed boolean;
  v_now timestamptz := now();
begin
  select * into v_actor from public.profiles where tid=p_tid and role in ('master_admin','admin','moderator') and not banned for update;
  if not found then raise exception 'Недостаточно прав' using errcode = 'TX403'; end if;
  if p_status not in ('open','in_progress','waiting_user','resolved','closed') then
    raise exception 'Некорректный статус обращения' using errcode = 'TX004';
  end if;
  select * into v_ticket from public.support_tickets where id=p_ticket_id for update;
  if not found then raise exception 'Обращение не найдено' using errcode = 'TX410'; end if;
  v_changed := v_ticket.status <> p_status;
  if v_changed then
    update public.support_tickets set status=p_status,updated_at=v_now,
      closed_at=case when p_status in ('resolved','closed') then v_now else null end
    where id=p_ticket_id;
    if p_status in ('resolved','closed') and v_ticket.status not in ('resolved','closed') then
      insert into public.notifications(tid,title,body)
      values(v_ticket.user_tid,'Обращение закрыто','Обращение №'||p_ticket_id||' отмечено как решённое. Если вопрос остался, открой его и напиши нам снова.');
    end if;
  end if;
  return jsonb_build_object('id',p_ticket_id,'status',p_status,'status_changed',v_changed,
    'previous_status',v_ticket.status,'actor_name',v_actor.name,'actor_role',v_actor.role,
    'user_tid',v_ticket.user_tid);
end; $$;

create or replace function public.tx_support_user_mark_read(p_tid bigint,p_ticket_id bigint,p_read_through timestamptz)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_read_at timestamptz;
begin
  if p_read_through is null then raise exception 'Не указана граница прочитанных сообщений' using errcode='TX004'; end if;
  update public.support_tickets set user_read_at=greatest(coalesce(user_read_at,'-infinity'::timestamptz),p_read_through)
   where id=p_ticket_id and user_tid=p_tid returning user_read_at into v_read_at;
  if not found then raise exception 'Обращение не найдено' using errcode='TX410'; end if;
  return jsonb_build_object('id',p_ticket_id,'read_at',v_read_at);
end; $$;

create or replace function public.tx_support_staff_mark_read(p_tid bigint,p_ticket_id bigint,p_read_through timestamptz)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_actor_tid bigint; v_read_at timestamptz;
begin
  select tid into v_actor_tid from public.profiles where tid=p_tid
    and role in ('master_admin','admin','moderator','analyst') and not banned for update;
  if not found then raise exception 'Недостаточно прав' using errcode='TX403'; end if;
  if p_read_through is null then raise exception 'Не указана граница прочитанных сообщений' using errcode='TX004'; end if;
  update public.support_tickets set staff_read_at=greatest(coalesce(staff_read_at,'-infinity'::timestamptz),p_read_through)
    where id=p_ticket_id returning staff_read_at into v_read_at;
  if not found then raise exception 'Обращение не найдено' using errcode='TX410'; end if;
  return jsonb_build_object('id',p_ticket_id,'read_at',v_read_at);
end; $$;

create or replace function public.tx_support_user_list(p_tid bigint,p_limit integer default 25,p_offset integer default 0)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_rows jsonb; v_has_more boolean;
begin
  if p_limit not between 1 and 50 or p_offset < 0 or p_offset > 100000 then
    raise exception 'Некорректные параметры списка' using errcode='TX004';
  end if;
  with page as (
    select t.id,t.user_tid,t.subject,t.category,t.status,t.created_at,t.updated_at,t.closed_at,
      t.user_read_at,t.staff_read_at,
      exists(select 1 from public.support_messages m where m.ticket_id=t.id and m.sender_role='staff'
        and (t.user_read_at is null or m.created_at>t.user_read_at)) as unread_for_user
    from public.support_tickets t where t.user_tid=p_tid
    order by t.updated_at desc,t.id desc offset p_offset limit p_limit+1
  )
  select coalesce(jsonb_agg(to_jsonb(x) order by x.updated_at desc,x.id desc) filter(where x.rn<=p_limit),'[]'::jsonb),
    coalesce(bool_or(x.rn>p_limit),false)
    into v_rows,v_has_more
  from (select page.*,row_number() over(order by updated_at desc,id desc) rn from page) x;
  return jsonb_build_object('tickets',v_rows,'has_more',v_has_more,'offset',p_offset,'limit',p_limit);
end; $$;

create or replace function public.tx_support_admin_list(p_tid bigint,p_limit integer default 25,p_offset integer default 0)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_rows jsonb; v_has_more boolean;
begin
  if p_limit not between 1 and 50 or p_offset < 0 or p_offset > 100000 then
    raise exception 'Некорректные параметры списка' using errcode='TX004';
  end if;
  if not exists(select 1 from public.profiles p where p.tid=p_tid and p.role in ('master_admin','admin','moderator','analyst') and not p.banned) then
    raise exception 'Недостаточно прав' using errcode='TX403';
  end if;
  with page as (
    select t.id,t.user_tid,t.subject,t.category,t.status,t.created_at,t.updated_at,t.closed_at,
      t.user_read_at,t.staff_read_at,p.name as user_name,p.username as user_username,
      exists(select 1 from public.support_messages m where m.ticket_id=t.id and m.sender_role='user'
        and (t.staff_read_at is null or m.created_at>t.staff_read_at)) as unread_for_staff
    from public.support_tickets t left join public.profiles p on p.tid=t.user_tid
    order by t.updated_at desc,t.id desc offset p_offset limit p_limit+1
  )
  select coalesce(jsonb_agg(to_jsonb(x) order by x.updated_at desc,x.id desc) filter(where x.rn<=p_limit),'[]'::jsonb),
    coalesce(bool_or(x.rn>p_limit),false)
    into v_rows,v_has_more
  from (select page.*,row_number() over(order by updated_at desc,id desc) rn from page) x;
  return jsonb_build_object('tickets',v_rows,'has_more',v_has_more,'offset',p_offset,'limit',p_limit);
end; $$;

revoke all on function public.tx_support_create(bigint,text,text,text) from public,anon,authenticated;
revoke all on function public.tx_support_user_reply(bigint,bigint,text) from public,anon,authenticated;
revoke all on function public.tx_support_admin_reply(bigint,bigint,text) from public,anon,authenticated;
revoke all on function public.tx_support_admin_status(bigint,bigint,text) from public,anon,authenticated;
revoke all on function public.tx_support_user_mark_read(bigint,bigint,timestamptz) from public,anon,authenticated;
revoke all on function public.tx_support_staff_mark_read(bigint,bigint,timestamptz) from public,anon,authenticated;
revoke all on function public.tx_support_user_list(bigint,integer,integer) from public,anon,authenticated;
revoke all on function public.tx_support_admin_list(bigint,integer,integer) from public,anon,authenticated;
grant execute on function public.tx_support_create(bigint,text,text,text) to service_role;
grant execute on function public.tx_support_user_reply(bigint,bigint,text) to service_role;
grant execute on function public.tx_support_admin_reply(bigint,bigint,text) to service_role;
grant execute on function public.tx_support_admin_status(bigint,bigint,text) to service_role;
grant execute on function public.tx_support_user_mark_read(bigint,bigint,timestamptz) to service_role;
grant execute on function public.tx_support_staff_mark_read(bigint,bigint,timestamptz) to service_role;
grant execute on function public.tx_support_user_list(bigint,integer,integer) to service_role;
grant execute on function public.tx_support_admin_list(bigint,integer,integer) to service_role;
