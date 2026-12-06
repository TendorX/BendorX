begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

select ok(
  exists (
    select 1 from pg_indexes
    where schemaname = 'public' and tablename = 'communities'
      and indexname = 'communities_pending_queue_idx'
  ),
  'pending community moderation queue has an ordered partial index'
);

select ok(
  exists (
    select 1 from pg_indexes
    where schemaname = 'public' and tablename = 'community_edit_revisions'
      and indexname = 'community_edit_revisions_pending_queue_idx'
  ),
  'pending community edit queue has an ordered partial index'
);

select ok(
  exists (
    select 1 from pg_indexes
    where schemaname = 'public' and tablename = 'community_reports'
      and indexname = 'community_reports_pending_created_idx'
      and indexdef ilike '%created_at DESC, id DESC%'
  ),
  'pending reports queue has a stable composite ordering index'
);

select * from finish();
rollback;
