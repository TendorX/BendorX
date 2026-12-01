
create or replace function public.tx_stats(p_actor bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
begin
  if not tx_is_staff(p_actor) then
    raise exception 'Недостаточно прав' using errcode = 'TX403';
  end if;
  return jsonb_build_object(
    'users', (select count(*) from profiles),
    'active24h', (select count(*) from profiles where last_seen > now() - interval '24 hours'),
    'banned', (select count(*) from profiles where banned),
    'approved', (select count(*) from communities where status = 'approved'),
    'pending', (select count(*) from communities where status = 'pending')
      + (select count(*) from community_edit_revisions where status = 'pending'),
    'votes', (select count(*) from votes where valid),
    'votes24h', (select count(*) from votes where valid and created_at > now() - interval '24 hours'),
    'clicks', (select coalesce(sum(clicks), 0) from communities)
  );
end
$function$;
