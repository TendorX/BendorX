-- Serialize owner-verification changes with concurrent staff-role changes.
-- Keep the authorization check, community update, and audit record in one transaction.
begin;

create or replace function public.tx_admin_set_owner_verified(
  p_actor bigint,
  p_community_id bigint,
  p_verified boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor public.profiles%rowtype;
  v_community public.communities%rowtype;
begin
  select * into v_actor
  from public.profiles
  where tid = p_actor
    and role in ('master_admin', 'admin')
    and not banned
  for update;

  if not found then
    raise exception 'Изменять подтверждение владельца может только администратор'
      using errcode = 'TX403';
  end if;

  select * into v_community
  from public.communities
  where id = p_community_id
  for update;

  if not found then
    raise exception 'Сообщество не найдено'
      using errcode = 'TX404';
  end if;

  update public.communities
  set owner_verified = coalesce(p_verified, false)
  where id = p_community_id
  returning * into v_community;

  insert into public.audit_log(actor_tid, action, target, details)
  values (
    p_actor,
    case when v_community.owner_verified then 'community_owner_verified'
      else 'community_owner_unverified' end,
    'community:' || p_community_id,
    jsonb_build_object('source', 'admin_panel')
  );

  return jsonb_build_object(
    'id', v_community.id,
    'owner_verified', v_community.owner_verified
  );
end;
$function$;

revoke all on function public.tx_admin_set_owner_verified(bigint, bigint, boolean)
  from public, anon, authenticated;
grant execute on function public.tx_admin_set_owner_verified(bigint, bigint, boolean)
  to service_role;

notify pgrst, 'reload schema';
commit;
