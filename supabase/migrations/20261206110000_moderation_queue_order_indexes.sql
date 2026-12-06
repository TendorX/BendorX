begin;

-- Moderation queues are ordered by creation time and ID. Partial composite
-- indexes keep those ordered scans efficient without indexing resolved rows.
create index if not exists communities_pending_queue_idx
  on public.communities (created_at desc, id desc)
  where status = 'pending' and deleted_at is null;

create index if not exists community_edit_revisions_pending_queue_idx
  on public.community_edit_revisions (created_at asc, id asc)
  where status = 'pending';

-- Keep the report queue's stable two-column ordering in the same index.
drop index if exists public.community_reports_pending_created_idx;
create index community_reports_pending_created_idx
  on public.community_reports (created_at desc, id desc)
  where status = 'pending';

commit;
