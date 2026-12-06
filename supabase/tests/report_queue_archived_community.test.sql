begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into public.profiles (tid, name, role)
values
  (900000000000011, 'AUDIT-027 Staff', 'master_admin'),
  (900000000000012, 'AUDIT-027 Reporter', 'user');

insert into public.communities (owner_tid, username, link, title, status)
values (900000000000011, 'audit027_archived_report_queue', 'https://t.me/audit027_archived_report_queue', 'AUDIT-027 report queue test', 'approved');

insert into public.community_reports (community_id, reporter_tid, category, description)
select id, 900000000000012, 'other', 'AUDIT-027 archive and restore queue visibility'
from public.communities
where username = 'audit027_archived_report_queue';

select is(
  jsonb_array_length(public.tx_report_queue_page(900000000000011, null, null, 50)->'items'),
  1,
  'pending report is visible before community archive'
);

select lives_ok(
  format(
    'select public.tx_admin_delete_with_reason(%s, %s, %L)',
    900000000000011,
    (select id from public.communities where username = 'audit027_archived_report_queue'),
    'AUDIT-027 archive test'
  ),
  'staff can archive the reported community'
);

select is(
  jsonb_array_length(public.tx_report_queue_page(900000000000011, null, null, 50)->'items'),
  0,
  'archived community report is hidden from moderation queue'
);

select is(
  (select status from public.community_reports where reporter_tid = 900000000000012),
  'pending'::text,
  'report remains pending while its community is archived'
);

select lives_ok(
  format(
    'select public.tx_admin_restore_with_reason(%s, %s, %L)',
    900000000000011,
    (select id from public.communities where username = 'audit027_archived_report_queue'),
    'AUDIT-027 restore test'
  ),
  'staff can restore the reported community'
);

select is(
  jsonb_array_length(public.tx_report_queue_page(900000000000011, null, null, 50)->'items'),
  1,
  'pending report reappears after community restore'
);

select is(
  (select status from public.community_reports where reporter_tid = 900000000000012),
  'pending'::text,
  'report remains pending after community restore'
);

select * from finish();
rollback;
