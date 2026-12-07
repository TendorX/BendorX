-- Return the global unread state after advancing the read watermark.
create or replace function public.tx_support_user_mark_read(p_tid bigint,p_ticket_id bigint,p_read_through timestamptz)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_read_at timestamptz; v_has_unread boolean;
begin
  if p_read_through is null then raise exception 'Не указана граница прочитанных сообщений' using errcode='TX004'; end if;
  update public.support_tickets set user_read_at=greatest(coalesce(user_read_at,'-infinity'::timestamptz),p_read_through)
    where id=p_ticket_id and user_tid=p_tid returning user_read_at into v_read_at;
  if not found then raise exception 'Обращение не найдено' using errcode='TX410'; end if;
  select exists(select 1 from public.support_tickets t where t.user_tid=p_tid and exists(
    select 1 from public.support_messages m where m.ticket_id=t.id and m.sender_role='staff'
      and (t.user_read_at is null or m.created_at>t.user_read_at))) into v_has_unread;
  return jsonb_build_object('id',p_ticket_id,'read_at',v_read_at,'has_unread',v_has_unread);
end; $$;

create or replace function public.tx_support_staff_mark_read(p_tid bigint,p_ticket_id bigint,p_read_through timestamptz)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_actor_tid bigint; v_read_at timestamptz; v_has_unread boolean;
begin
  select tid into v_actor_tid from public.profiles where tid=p_tid and role in ('master_admin','admin','moderator','analyst') and not banned for update;
  if not found then raise exception 'Недостаточно прав' using errcode='TX403'; end if;
  if p_read_through is null then raise exception 'Не указана граница прочитанных сообщений' using errcode='TX004'; end if;
  update public.support_tickets set staff_read_at=greatest(coalesce(staff_read_at,'-infinity'::timestamptz),p_read_through)
    where id=p_ticket_id returning staff_read_at into v_read_at;
  if not found then raise exception 'Обращение не найдено' using errcode='TX410'; end if;
  select exists(select 1 from public.support_tickets t where exists(
    select 1 from public.support_messages m where m.ticket_id=t.id and m.sender_role='user'
      and (t.staff_read_at is null or m.created_at>t.staff_read_at))) into v_has_unread;
  return jsonb_build_object('id',p_ticket_id,'read_at',v_read_at,'has_unread',v_has_unread);
end; $$;