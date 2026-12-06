begin;

-- The polling path needs only unread flags; avoid transferring full message histories.
create index if not exists support_messages_ticket_sender_created_idx
  on public.support_messages (ticket_id, sender_role, created_at desc);

create or replace function public.tx_support_user_unread(p_tid bigint)
returns table(ticket_id bigint, unread boolean)
language sql
security definer
set search_path = ''
as $function$
  select
    t.id,
    exists (
      select 1
      from public.support_messages m
      where m.ticket_id = t.id
        and m.sender_role = 'staff'
        and (t.user_read_at is null or m.created_at > t.user_read_at)
    )
  from public.support_tickets t
  where t.user_tid = p_tid
  order by t.updated_at desc, t.id desc
  limit 50;
$function$;

create or replace function public.tx_support_staff_unread(p_tid bigint)
returns table(ticket_id bigint, unread boolean)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor_tid bigint;
begin
  select p.tid into v_actor_tid
  from public.profiles p
  where p.tid = p_tid
    and p.role in ('master_admin', 'admin', 'moderator')
    and not p.banned;

  if not found then
    raise exception 'Недостаточно прав'
      using errcode = 'TX403';
  end if;

  return query
    select
      t.id,
      exists (
        select 1
        from public.support_messages m
        where m.ticket_id = t.id
          and m.sender_role = 'user'
          and (t.staff_read_at is null or m.created_at > t.staff_read_at)
      )
    from public.support_tickets t
    order by t.updated_at desc, t.id desc
    limit 100;
end;
$function$;

revoke all on function public.tx_support_user_unread(bigint)
  from public, anon, authenticated;
revoke all on function public.tx_support_staff_unread(bigint)
  from public, anon, authenticated;
grant execute on function public.tx_support_user_unread(bigint)
  to service_role;
grant execute on function public.tx_support_staff_unread(bigint)
  to service_role;

notify pgrst, 'reload schema';
commit;
