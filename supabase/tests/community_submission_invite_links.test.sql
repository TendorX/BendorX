begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into public.profiles (tid, name, role)
values (900000000000011, 'Invite Link Test User', 'user');

select lives_ok(
  $$select public.tx_submit_multi_complete(
    900000000000011, 'invite_plus_test', 'Invite Plus Test', '',
    array[(select id from public.categories where active order by id limit 1)],
    array[]::text[], 'group', 'https://t.me/+AbCd_123-x/', null, null,
    null, null, null, false, null
  )$$,
  'valid t.me plus invite links are accepted'
);

select lives_ok(
  $$select public.tx_submit_multi_complete(
    900000000000011, 'invite_joinchat_test', 'Invite Joinchat Test', '',
    array[(select id from public.categories where active order by id limit 1)],
    array[]::text[], 'group', 'https://t.me/joinchat/AbCd_123-x', null, null,
    null, null, null, false, null
  )$$,
  'valid legacy t.me joinchat invite links are accepted'
);

select lives_ok(
  $$select public.tx_submit_multi_complete(
    900000000000011, 'invite_telegram_me_test', 'Invite Telegram Me Test', '',
    array[(select id from public.categories where active order by id limit 1)],
    array[]::text[], 'group', 'https://www.telegram.me/+AbCd_123-x', null, null,
    null, null, null, false, null
  )$$,
  'valid www.telegram.me invite links are accepted'
);

select lives_ok(
  $$select public.tx_submit_multi_complete(
    900000000000011, 'invite_uppercase_host_test', 'Invite Uppercase Host Test', '',
    array[(select id from public.categories where active order by id limit 1)],
    array[]::text[], 'group', 'HTTPS://T.ME/+AbCd_123-x', null, null,
    null, null, null, false, null
  )$$,
  'Telegram invite host matching is case-insensitive'
);

select throws_ok(
  $$select public.tx_submit_multi_complete(
    900000000000011, 'invite_public_link_test', 'Invite Public Link Test', '',
    array[(select id from public.categories where active order by id limit 1)],
    array[]::text[], 'group', 'https://t.me/not-an-invite', null, null,
    null, null, null, false, null
  )$$,
  'TX004',
  'Некорректная пригласительная ссылка Telegram',
  'ordinary public Telegram links are rejected as private invite links'
);

select throws_ok(
  $$select public.tx_submit_multi_complete(
    900000000000011, 'invite_external_link_test', 'Invite External Link Test', '',
    array[(select id from public.categories where active order by id limit 1)],
    array[]::text[], 'group', 'https://example.com/+AbCd_123-x', null, null,
    null, null, null, false, null
  )$$,
  'TX004',
  'Некорректная пригласительная ссылка Telegram',
  'non-Telegram invite links are rejected'
);

select * from finish();
rollback;
