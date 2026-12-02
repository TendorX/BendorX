begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into public.profiles (tid, name, role)
values
  (900000000000001, 'Audit Test Admin', 'master_admin'),
  (900000000000002, 'Audit Test Reporter', 'user');

insert into public.communities (owner_tid, username, link, title, status)
values (900000000000001, 'audit_atomic_report_test', 'https://t.me/audit_atomic_report_test', 'Atomic report test', 'approved');

insert into public.community_reports (community_id, reporter_tid, category, description)
select id, 900000000000002, 'other', 'Atomic notification transaction test'
from public.communities where username = 'audit_atomic_report_test';

create or replace function public.test_fail_report_notification_insert()
returns trigger
language plpgsql
as $$
begin
  if new.tid = 900000000000002 then
    raise exception 'forced notification insert failure' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger test_fail_report_notification_insert
before insert on public.notifications
for each row execute function public.test_fail_report_notification_insert();

select throws_ok(
  format(
    'select public.tx_resolve_report(900000000000001, %s, %L, %L, %L, %L)',
    (select id from public.community_reports where reporter_tid = 900000000000002),
    'resolved', 'Тестовый комментарий', 'freeze', 'Тестовая причина заморозки'
  ),
  'P0001',
  'forced notification insert failure',
  'notification failure aborts report resolution'
);

select is(
  (select status from public.community_reports where reporter_tid = 900000000000002),
  'pending'::text,
  'report status rolls back when notification insert fails'
);

select is(
  (select status from public.communities where username = 'audit_atomic_report_test'),
  'approved'::text,
  'community action rolls back when notification insert fails'
);

drop trigger test_fail_report_notification_insert on public.notifications;
drop function public.test_fail_report_notification_insert();

select lives_ok(
  format(
    'select public.tx_resolve_report(900000000000001, %s, %L, %L, %L, %L)',
    (select id from public.community_reports where reporter_tid = 900000000000002),
    'resolved', 'Тестовый комментарий', 'none', null
  ),
  'report resolution succeeds when notification insert succeeds'
);

select is(
  (select status from public.community_reports where reporter_tid = 900000000000002),
  'resolved'::text,
  'successful resolution commits report status'
);

select ok(
  (select count(*) = 1 and bool_and(title = 'Жалоба принята' and body like '%Комментарий модератора: Тестовый комментарий%')
   from public.notifications where tid = 900000000000002),
  'successful resolution commits exactly one matching in-app notification'
);

select * from finish();
rollback;
