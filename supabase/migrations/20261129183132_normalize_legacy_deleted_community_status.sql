update public.communities set status = 'deleted', admin_action_at = coalesce(admin_action_at, deleted_at) where deleted_at is not null and status <> 'deleted';
