begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into public.profiles (tid, name, role)
values
  (900000000000003, 'Support Test User', 'user'),
  (900000000000004, 'Support Test Stranger', 'user'),
  (900000000000005, 'Support Test Admin', 'master_admin'),
  (900000000000006, 'Support Cap Test User', 'user');

create temporary table support_test_ticket (id bigint not null);

select lives_ok(
  $$insert into pg_temp.support_test_ticket
    select (public.tx_support_create(
      900000000000003, 'Тест поддержки', 'technical', 'Подробное описание тестовой проблемы'
    )->'ticket'->>'id')::bigint$$,
  'support creation stores a ticket and its first message atomically'
);

select is(
  (select count(*)::integer from public.support_tickets where user_tid = 900000000000003),
  1,
  'support creation creates exactly one ticket'
);

select is(
  (select count(*)::integer from public.support_messages m
   join pg_temp.support_test_ticket t on t.id = m.ticket_id),
  1,
  'support creation creates exactly one initial message'
);

select lives_ok(
  format(
    'select public.tx_support_admin_reply(900000000000005, %s, %L)',
    (select id from pg_temp.support_test_ticket),
    'Ответ поддержки'
  ),
  'authorized staff can reply to a support ticket'
);

select is(
  (select status from public.support_tickets t
   join pg_temp.support_test_ticket x on x.id = t.id),
  'waiting_user'::text,
  'staff reply moves the ticket to waiting_user'
);

select lives_ok(
  format(
    'select public.tx_support_admin_status(900000000000005, %s, %L)',
    (select id from pg_temp.support_test_ticket),
    'resolved'
  ),
  'authorized staff can resolve a support ticket'
);

select is(
  (select status from public.support_tickets t
   join pg_temp.support_test_ticket x on x.id = t.id),
  'resolved'::text,
  'ticket resolution persists the resolved status'
);

select is(
  (select count(*)::integer from public.notifications where tid = 900000000000003 and title = 'Обращение закрыто'),
  1,
  'first transition to resolved creates one in-app notification'
);

select lives_ok(
  format(
    'select public.tx_support_admin_status(900000000000005, %s, %L)',
    (select id from pg_temp.support_test_ticket),
    'resolved'
  ),
  'repeating the resolved status is idempotent'
);

select is(
  (select count(*)::integer from public.notifications where tid = 900000000000003 and title = 'Обращение закрыто'),
  1,
  'repeating resolved does not duplicate the close notification'
);

select lives_ok(
  format(
    'select public.tx_support_user_reply(900000000000003, %s, %L)',
    (select id from pg_temp.support_test_ticket),
    'Проблема всё ещё актуальна'
  ),
  'ticket owner can reply after resolution to reopen the conversation'
);

select is(
  (select status from public.support_tickets t
   join pg_temp.support_test_ticket x on x.id = t.id),
  'open'::text,
  'owner reply reopens the ticket'
);

select throws_ok(
  format(
    'select public.tx_support_user_reply(900000000000004, %s, %L)',
    (select id from pg_temp.support_test_ticket),
    'Чужое обращение'
  ),
  'TX410',
  'Обращение не найдено',
  'another user cannot reply to someone else ticket'
);

select lives_ok(
  $query$do $body$
    declare
      i integer;
    begin
      for i in 1..5 loop
        perform public.tx_support_create(
          900000000000006,
          'Тестовый запрос ' || i,
          'technical',
          'Описание тестового обращения ' || i
        );
      end loop;
    end;
  $body$query$,
  'a user can create five active support tickets'
);

select throws_ok(
  $$select public.tx_support_create(
      900000000000006,
      'Шестое обращение',
      'technical',
      'Описание шестого тестового обращения'
    )$$,
  'TX429',
  'У тебя уже есть 5 незакрытых обращений. Продолжи переписку в одном из них.',
  'the sixth active support ticket is rejected'
);

select is(
  (select count(*)::integer from public.support_tickets
   where user_tid = 900000000000006 and status in ('open','in_progress','waiting_user')),
  5,
  'the active ticket cap remains five'
);

select * from finish();
rollback;
