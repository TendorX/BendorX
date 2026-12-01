update public.communities c
set admin_action_at = (
      select al.created_at from public.audit_log al
      where al.target = 'community:' || c.id::text and al.action = 'community_frozen'
      order by al.created_at desc limit 1
    ),
    admin_action_by = (
      select al.actor_tid from public.audit_log al
      where al.target = 'community:' || c.id::text and al.action = 'community_frozen'
      order by al.created_at desc limit 1
    ),
    admin_action_reason = (
      select nullif(al.details->>'reason','') from public.audit_log al
      where al.target = 'community:' || c.id::text and al.action = 'community_frozen'
      order by al.created_at desc limit 1
    )
where c.status = 'frozen' and c.admin_action_at is null
  and exists (
      select 1 from public.audit_log al
      where al.target = 'community:' || c.id::text and al.action = 'community_frozen'
  );

