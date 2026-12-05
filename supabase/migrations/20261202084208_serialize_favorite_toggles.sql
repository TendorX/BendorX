-- Serialize favorite toggles for the same community and protect the
-- community row from concurrent deletion/archive while the toggle runs.
begin;

create or replace function public.tx_fav(p_tid bigint, p_id bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
    v_community_id bigint;
begin
    -- The community row is the serialization point. It also ensures that
    -- community deletion waits until the favorite mutation has completed.
    select c.id
      into v_community_id
    from public.communities c
    where c.id = p_id
      and c.status = 'approved'
      and c.deleted_at is null
    for update;

    if not found then
        raise exception 'Сообщество недоступно'
            using errcode = 'TX002';
    end if;

    delete from public.favorites
    where tid = p_tid
      and community_id = p_id;

    if found then
        return false;
    end if;

    insert into public.favorites (community_id, tid)
    values (p_id, p_tid);

    return true;
end;
$function$;

commit;
