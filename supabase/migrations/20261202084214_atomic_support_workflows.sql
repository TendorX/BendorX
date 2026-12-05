-- Make support ticket creation, replies and status transitions atomic.
-- A per-user profile row lock serializes the open-ticket cap; ticket row locks
-- serialize messages and status changes for each conversation.
begin;

create or replace function public.tx_support_create(
    p_tid bigint,
    p_subject text,
    p_category text,
    p_message text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
    v_user_tid bigint;
    v_open_count integer;
    v_ticket public.support_tickets%rowtype;
    v_message public.support_messages%rowtype;
begin
    select p.tid into v_user_tid
    from public.profiles p
    where p.tid = p_tid
    for update;

    if not found then
        raise exception 'Профиль пользователя не найден'
            using errcode = 'TX410';
    end if;

    if char_length(coalesce(p_subject, '')) not between 4 and 120
       or p_category is null
       or p_category not in ('account','community','payments','technical','other')
       or char_length(coalesce(p_message, '')) not between 10 and 4000 then
        raise exception 'Некорректные данные обращения'
            using errcode = 'TX004';
    end if;

    select count(*)::integer into v_open_count
    from public.support_tickets t
    where t.user_tid = p_tid
      and t.status in ('open', 'in_progress', 'waiting_user');

    if v_open_count >= 5 then
        raise exception 'У тебя уже есть 5 незакрытых обращений. Продолжи переписку в одном из них.'
            using errcode = 'TX429';
    end if;

    insert into public.support_tickets (user_tid, subject, category)
    values (p_tid, p_subject, p_category)
    returning * into v_ticket;

    insert into public.support_messages (ticket_id, sender_tid, sender_role, body)
    values (v_ticket.id, p_tid, 'user', p_message)
    returning * into v_message;

    return jsonb_build_object(
        'ticket', jsonb_build_object(
            'id', v_ticket.id,
            'subject', v_ticket.subject,
            'category', v_ticket.category,
            'status', v_ticket.status,
            'created_at', v_ticket.created_at,
            'updated_at', v_ticket.updated_at
        ),
        'message', jsonb_build_object(
            'id', v_message.id,
            'sender_role', v_message.sender_role,
            'body', v_message.body,
            'created_at', v_message.created_at
        )
    );
end;
$function$;

create or replace function public.tx_support_user_reply(
    p_tid bigint,
    p_ticket_id bigint,
    p_message text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
    v_ticket public.support_tickets%rowtype;
    v_message public.support_messages%rowtype;
begin
    if char_length(coalesce(p_message, '')) not between 2 and 4000 then
        raise exception 'Некорректный текст сообщения'
            using errcode = 'TX004';
    end if;

    select * into v_ticket
    from public.support_tickets
    where id = p_ticket_id and user_tid = p_tid
    for update;

    if not found then
        raise exception 'Обращение не найдено'
            using errcode = 'TX410';
    end if;

    insert into public.support_messages (ticket_id, sender_tid, sender_role, body)
    values (p_ticket_id, p_tid, 'user', p_message)
    returning * into v_message;

    update public.support_tickets
    set status = 'open', updated_at = v_message.created_at, closed_at = null
    where id = p_ticket_id;

    return jsonb_build_object(
        'id', v_message.id,
        'created_at', v_message.created_at,
        'status', 'open'
    );
end;
$function$;

create or replace function public.tx_support_admin_reply(
    p_tid bigint,
    p_ticket_id bigint,
    p_message text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
    v_ticket public.support_tickets%rowtype;
    v_message public.support_messages%rowtype;
    v_actor_tid bigint;
begin
    -- Serialize authorization with concurrent staff-role changes.
    select p.tid into v_actor_tid
    from public.profiles p
    where p.tid = p_tid
      and p.role in ('master_admin', 'admin', 'moderator')
      and not p.banned
    for update;

    if not found then
        raise exception 'Недостаточно прав'
            using errcode = 'TX403';
    end if;

    if char_length(coalesce(p_message, '')) not between 2 and 4000 then
        raise exception 'Некорректный текст сообщения'
            using errcode = 'TX004';
    end if;

    select * into v_ticket
    from public.support_tickets
    where id = p_ticket_id
    for update;

    if not found then
        raise exception 'Обращение не найдено'
            using errcode = 'TX410';
    end if;

    insert into public.support_messages (ticket_id, sender_tid, sender_role, body)
    values (p_ticket_id, p_tid, 'staff', p_message)
    returning * into v_message;

    update public.support_tickets
    set status = 'waiting_user', updated_at = v_message.created_at, closed_at = null
    where id = p_ticket_id;

    return jsonb_build_object(
        'id', v_message.id,
        'created_at', v_message.created_at,
        'status', 'waiting_user'
    );
end;
$function$;

create or replace function public.tx_support_admin_status(
    p_tid bigint,
    p_ticket_id bigint,
    p_status text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
    v_ticket public.support_tickets%rowtype;
    v_now timestamptz := now();
    v_actor_tid bigint;
begin
    -- Serialize authorization with concurrent staff-role changes.
    select p.tid into v_actor_tid
    from public.profiles p
    where p.tid = p_tid
      and p.role in ('master_admin', 'admin', 'moderator')
      and not p.banned
    for update;

    if not found then
        raise exception 'Недостаточно прав'
            using errcode = 'TX403';
    end if;

    if p_status is null or p_status not in ('open', 'in_progress', 'waiting_user', 'resolved', 'closed') then
        raise exception 'Некорректный статус обращения'
            using errcode = 'TX004';
    end if;

    select * into v_ticket
    from public.support_tickets
    where id = p_ticket_id
    for update;

    if not found then
        raise exception 'Обращение не найдено'
            using errcode = 'TX410';
    end if;

    update public.support_tickets
    set status = p_status,
        updated_at = v_now,
        closed_at = case when p_status in ('resolved', 'closed') then v_now else null end
    where id = p_ticket_id;

    if p_status in ('resolved', 'closed')
       and v_ticket.status not in ('resolved', 'closed') then
        insert into public.notifications (tid, title, body)
        values (
            v_ticket.user_tid,
            'Обращение закрыто',
            'Обращение №' || p_ticket_id || ' отмечено как решённое. Если вопрос остался, открой его и напиши нам снова.'
        );
    end if;

    return jsonb_build_object('id', p_ticket_id, 'status', p_status);
end;
$function$;

create or replace function public.tx_support_admin_mark_read(
    p_tid bigint,
    p_ticket_id bigint
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
    v_actor_tid bigint;
    v_ticket_id bigint;
    v_read_at timestamptz;
begin
    -- Serialize authorization with concurrent staff-role changes.
    select p.tid into v_actor_tid
    from public.profiles p
    where p.tid = p_tid
      and p.role in ('master_admin', 'admin', 'moderator')
      and not p.banned
    for update;

    if not found then
        raise exception 'Недостаточно прав'
            using errcode = 'TX403';
    end if;

    update public.support_tickets
    set staff_read_at = now()
    where id = p_ticket_id
    returning id, staff_read_at into v_ticket_id, v_read_at;

    if not found then
        raise exception 'Обращение не найдено'
            using errcode = 'TX410';
    end if;

    return jsonb_build_object('id', v_ticket_id, 'read_at', v_read_at);
end;
$function$;

revoke all on function public.tx_support_create(bigint, text, text, text) from public, anon, authenticated;
revoke all on function public.tx_support_user_reply(bigint, bigint, text) from public, anon, authenticated;
revoke all on function public.tx_support_admin_reply(bigint, bigint, text) from public, anon, authenticated;
revoke all on function public.tx_support_admin_status(bigint, bigint, text) from public, anon, authenticated;
revoke all on function public.tx_support_admin_mark_read(bigint, bigint) from public, anon, authenticated;
grant execute on function public.tx_support_create(bigint, text, text, text) to service_role;
grant execute on function public.tx_support_user_reply(bigint, bigint, text) to service_role;
grant execute on function public.tx_support_admin_reply(bigint, bigint, text) to service_role;
grant execute on function public.tx_support_admin_status(bigint, bigint, text) to service_role;
grant execute on function public.tx_support_admin_mark_read(bigint, bigint) to service_role;

notify pgrst, 'reload schema';
commit;
