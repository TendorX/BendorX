-- Bounded support ticket queues. Conversation bodies are loaded only on demand.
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

revoke all on function public.tx_support_user_list(bigint,integer,integer) from public,anon,authenticated;
revoke all on function public.tx_support_admin_list(bigint,integer,integer) from public,anon,authenticated;
grant execute on function public.tx_support_user_list(bigint,integer,integer) to service_role;
grant execute on function public.tx_support_admin_list(bigint,integer,integer) to service_role;
