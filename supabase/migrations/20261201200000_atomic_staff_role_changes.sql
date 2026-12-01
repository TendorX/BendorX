-- Change staff roles and write the audit record in one transaction.
-- Lock both actor and target profiles so concurrent role changes cannot
-- produce a stale from/to audit record.
begin;

create or replace function public.tx_staff_set_role(
    p_actor bigint,
    p_target bigint,
    p_role text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
    v_actor_tid bigint;
    v_target public.profiles%rowtype;
    v_previous_role text;
begin
    select p.tid into v_actor_tid
    from public.profiles p
    where p.tid = p_actor
      and p.role = 'master_admin'
      and not p.banned
    for update;

    if not found then
        raise exception 'Выдавать и снимать роли может только главный администратор'
            using errcode = 'TX403';
    end if;

    if p_target = p_actor then
        raise exception 'Нельзя изменить собственную роль из этой панели'
            using errcode = 'TX004';
    end if;

    if p_role is null or p_role not in ('user', 'admin', 'moderator') then
        raise exception 'Недопустимая роль'
            using errcode = 'TX004';
    end if;

    select * into v_target
    from public.profiles
    where tid = p_target
    for update;

    if not found then
        raise exception 'Пользователь не найден'
            using errcode = 'TX411';
    end if;

    if v_target.role = 'master_admin' then
        raise exception 'Нельзя изменить роль главного администратора'
            using errcode = 'TX403';
    end if;

    v_previous_role := v_target.role;

    update public.profiles
    set role = p_role
    where tid = p_target
    returning * into v_target;

    insert into public.audit_log (
        actor_tid, action, target, details
    )
    values (
        p_actor,
        'staff_role_change',
        'user:' || p_target,
        jsonb_build_object(
            'from', v_previous_role,
            'to', p_role,
            'username', v_target.username
        )
    );

    return jsonb_build_object(
        'tid', v_target.tid,
        'name', v_target.name,
        'username', v_target.username,
        'from_role', v_previous_role,
        'role', v_target.role
    );
end;
$function$;

revoke all on function public.tx_staff_set_role(bigint, bigint, text) from public, anon, authenticated;
grant execute on function public.tx_staff_set_role(bigint, bigint, text) to service_role;

commit;

notify pgrst, 'reload schema';
commit;
