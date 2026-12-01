-- A moderation decision may only transition a currently pending submission.
-- Concurrent moderators then serialize on the community row: the first wins,
-- and later decisions receive a conflict instead of overwriting it.
begin;

create or replace function public.tx_moderate(
    p_actor bigint,
    p_id bigint,
    p_status text,
    p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
    m public.communities%rowtype;
    v_actor_tid bigint;
begin
    -- Serialize authorization with concurrent staff-role changes.
    select p.tid into v_actor_tid
    from public.profiles p
    where p.tid = p_actor
      and p.role in ('master_admin', 'admin', 'moderator')
      and not p.banned
    for update;

    if not found then
        raise exception 'Недостаточно прав'
            using errcode = 'TX403';
    end if;

    if p_status is null or
       p_status not in (
           'approved', 'rejected', 'changes', 'hidden', 'blocked'
       ) then
        raise exception 'Неверный статус'
            using errcode = 'TX004';
    end if;

    if p_status in ('rejected', 'changes', 'blocked')
       and char_length(coalesce(trim(p_reason), '')) < 3 then
        raise exception 'Укажите причину'
            using errcode = 'TX005';
    end if;

    update public.communities
    set
        status = p_status,
        reject_reason = case
            when p_status in ('rejected', 'changes', 'blocked')
            then left(trim(p_reason), 300)
            else null
        end,
        approved_at = case
            when p_status = 'approved'
            then coalesce(approved_at, now())
            else approved_at
        end
    where id = p_id
      and status = 'pending'
      and deleted_at is null
    returning * into m;

    if not found then
        if exists (
            select 1
            from public.communities
            where id = p_id
              and deleted_at is null
        ) then
            raise exception 'Заявка уже рассмотрена другим модератором. Обновите очередь.'
                using errcode = 'TX409';
        end if;

        raise exception 'Сообщество не найдено'
            using errcode = 'TX006';
    end if;

    insert into public.audit_log (
        actor_tid, action, target, details
    )
    values (
        p_actor,
        'moderate',
        'community:' || p_id,
        jsonb_build_object(
            'status', p_status,
            'reason', p_reason
        )
    );

    insert into public.notifications (tid, title, body)
    values (
        m.owner_tid,
        case p_status
            when 'approved' then 'Сообщество одобрено'
            when 'rejected' then 'Заявка отклонена'
            when 'changes' then 'Нужны исправления'
            when 'hidden' then 'Сообщество скрыто'
            else 'Сообщество заблокировано'
        end,
        m.title || coalesce(' — ' || m.reject_reason, '')
    );
end;
$function$;

commit;
