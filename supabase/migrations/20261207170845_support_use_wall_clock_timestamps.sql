-- Use wall-clock timestamps after row locks so waiting transactions do not write stale activity times.
create or replace function public.tx_support_create(p_tid bigint, p_subject text, p_category text, p_message text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_profile public.profiles%rowtype; v_open_count integer; v_ticket public.support_tickets%rowtype; v_message public.support_messages%rowtype; v_now timestamptz;
begin
  select * into v_profile from public.profiles where tid=p_tid for update;
  if not found or v_profile.banned then raise exception 'Профиль пользователя не найден или доступ ограничен' using errcode='TX403'; end if;
  v_now := clock_timestamp();
  if char_length(coalesce(p_subject,'')) not between 4 and 120
     or p_category is null or p_category not in ('account','community','payments','technical','other')
     or char_length(coalesce(p_message,'')) not between 10 and 4000 then
    raise exception 'Некорректные данные обращения' using errcode='TX004';
  end if;
  select count(*)::integer into v_open_count from public.support_tickets where user_tid=p_tid and status in ('open','in_progress','waiting_user');
  if v_open_count>=5 then raise exception 'У тебя уже есть 5 незакрытых обращений. Продолжи переписку в одном из них.' using errcode='TX429'; end if;
  insert into public.support_tickets(user_tid,subject,category,created_at,updated_at) values(p_tid,p_subject,p_category,v_now,v_now) returning * into v_ticket;
  insert into public.support_messages(ticket_id,sender_tid,sender_role,body,created_at) values(v_ticket.id,p_tid,'user',p_message,v_now) returning * into v_message;
  return jsonb_build_object('ticket',jsonb_build_object('id',v_ticket.id,'subject',v_ticket.subject,'category',v_ticket.category,'status',v_ticket.status,'created_at',v_ticket.created_at,'updated_at',v_message.created_at),
    'message',jsonb_build_object('id',v_message.id,'sender_role','user','sender_name',v_profile.name,'body',v_message.body,'created_at',v_message.created_at));
end; $$;

create or replace function public.tx_support_user_reply(p_tid bigint,p_ticket_id bigint,p_message text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_ticket public.support_tickets%rowtype; v_message public.support_messages%rowtype; v_last_message_at timestamptz; v_now timestamptz; v_notify boolean; v_new_status text;
begin
  if char_length(coalesce(p_message,'')) not between 2 and 4000 then raise exception 'Некорректный текст сообщения' using errcode='TX004'; end if;
  select * into v_ticket from public.support_tickets where id=p_ticket_id and user_tid=p_tid for update;
  if not found then raise exception 'Обращение не найдено' using errcode='TX410'; end if;
  v_now := clock_timestamp();
  select max(created_at) into v_last_message_at from public.support_messages where ticket_id=p_ticket_id;
  v_notify := v_last_message_at is null or v_now-v_last_message_at>=interval '5 minutes';
  insert into public.support_messages(ticket_id,sender_tid,sender_role,body,created_at) values(p_ticket_id,p_tid,'user',p_message,v_now) returning * into v_message;
  v_new_status := case when v_ticket.status in ('waiting_user','resolved','closed') then 'open' else v_ticket.status end;
  update public.support_tickets set status=v_new_status,updated_at=v_now,closed_at=null where id=p_ticket_id;
  return jsonb_build_object('id',v_message.id,'created_at',v_message.created_at,'status',v_new_status,'should_notify_staff',v_notify);
end; $$;

create or replace function public.tx_support_admin_reply(p_tid bigint,p_ticket_id bigint,p_message text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_actor public.profiles%rowtype; v_ticket public.support_tickets%rowtype; v_message public.support_messages%rowtype; v_last_message_at timestamptz; v_now timestamptz; v_notify boolean;
begin
  select * into v_actor from public.profiles where tid=p_tid and role in ('master_admin','admin','moderator') and not banned for update;
  if not found then raise exception 'Недостаточно прав' using errcode='TX403'; end if;
  if char_length(coalesce(p_message,'')) not between 2 and 4000 then raise exception 'Некорректный текст сообщения' using errcode='TX004'; end if;
  select * into v_ticket from public.support_tickets where id=p_ticket_id for update;
  if not found then raise exception 'Обращение не найдено' using errcode='TX410'; end if;
  if v_ticket.status<>'in_progress' then raise exception 'Сначала нажми «В работу», чтобы ответить пользователю' using errcode='TX409'; end if;
  v_now := clock_timestamp();
  select max(created_at) into v_last_message_at from public.support_messages where ticket_id=p_ticket_id;
  v_notify := v_last_message_at is null or v_now-v_last_message_at>=interval '5 minutes';
  insert into public.support_messages(ticket_id,sender_tid,sender_role,body,created_at) values(p_ticket_id,p_tid,'staff',p_message,v_now) returning * into v_message;
  update public.support_tickets set updated_at=v_now where id=p_ticket_id;
  if v_notify then insert into public.notifications(tid,title,body) values(v_ticket.user_tid,'Ответ техподдержки','В обращении №'||p_ticket_id||' появился новый ответ. Открой техподдержку, чтобы продолжить переписку.'); end if;
  return jsonb_build_object('id',v_message.id,'created_at',v_message.created_at,'status','in_progress','should_notify_user',v_notify,'sender_name',v_actor.name,'sender_role',v_actor.role);
end; $$;

create or replace function public.tx_support_admin_status(p_tid bigint,p_ticket_id bigint,p_status text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_actor public.profiles%rowtype; v_ticket public.support_tickets%rowtype; v_changed boolean; v_now timestamptz;
begin
  select * into v_actor from public.profiles where tid=p_tid and role in ('master_admin','admin','moderator') and not banned for update;
  if not found then raise exception 'Недостаточно прав' using errcode='TX403'; end if;
  if p_status is null or p_status not in ('open','in_progress','waiting_user','resolved','closed') then raise exception 'Некорректный статус обращения' using errcode='TX004'; end if;
  select * into v_ticket from public.support_tickets where id=p_ticket_id for update;
  if not found then raise exception 'Обращение не найдено' using errcode='TX410'; end if;
  v_now := clock_timestamp();
  v_changed := v_ticket.status<>p_status;
  if v_changed then
    update public.support_tickets set status=p_status,updated_at=v_now,closed_at=case when p_status in ('resolved','closed') then v_now else null end where id=p_ticket_id;
    if p_status in ('resolved','closed') and v_ticket.status not in ('resolved','closed') then
      insert into public.notifications(tid,title,body) values(v_ticket.user_tid,'Обращение закрыто','Обращение №'||p_ticket_id||' отмечено как решённое. Если вопрос остался, открой его и напиши нам снова.');
    end if;
  end if;
  return jsonb_build_object('id',p_ticket_id,'status',p_status,'status_changed',v_changed,'previous_status',v_ticket.status,'actor_name',v_actor.name,'actor_role',v_actor.role,'user_tid',v_ticket.user_tid);
end; $$;
