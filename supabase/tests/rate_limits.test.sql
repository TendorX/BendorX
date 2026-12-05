begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

insert into public.profiles (tid, name, role, banned)
values
  (900000000000091, 'Rate Limit User', 'user', false),
  (900000000000092, 'Rate Limit Master Admin', 'master_admin', false),
  (900000000000093, 'Rate Limit Banned Admin', 'master_admin', true),
  (900000000000094, 'Rate Limit Community Owner', 'user', false);

create temp table rate_limit_test_ids (community_id bigint);

with inserted as (
  insert into public.communities (
    owner_tid, username, link, title, description, kind, status
  )
  values (
    900000000000094,
    'rltest900000000000094',
    'https://t.me/rltest900000000000094',
    'Rate Limit Test Community',
    '',
    'group',
    'approved'
  )
  returning id
)
insert into rate_limit_test_ids (community_id)
select id from inserted;

select ok(
  (select relrowsecurity from pg_class where oid = 'public.api_rate_limits'::regclass),
  'rate limit counters have RLS enabled'
);

select ok(
  not has_table_privilege('anon', 'public.api_rate_limits', 'SELECT'),
  'anon cannot read rate limit counters'
);

select ok(
  not has_table_privilege('authenticated', 'public.api_rate_limits', 'SELECT'),
  'authenticated cannot read rate limit counters'
);

select ok(
  not has_table_privilege('service_role', 'public.api_rate_limits', 'SELECT'),
  'service_role accesses counters only through the definer RPC'
);

select ok(
  has_function_privilege('service_role', 'public.tx_rate_limit_consume(text,bigint,integer,integer)', 'EXECUTE'),
  'service_role can execute the rate limit RPC'
);

select ok(
  not has_function_privilege('anon', 'public.tx_rate_limit_consume(text,bigint,integer,integer)', 'EXECUTE'),
  'anon cannot execute the rate limit RPC'
);

select ok(
  not has_function_privilege('authenticated', 'public.tx_rate_limit_consume(text,bigint,integer,integer)', 'EXECUTE'),
  'authenticated cannot execute the rate limit RPC'
);

select ok(
  exists (
    select 1 from pg_trigger
    where tgrelid = 'public.votes'::regclass
      and tgname = 'trg_limit_vote'
      and not tgisinternal
  ),
  'vote rate limit trigger is installed'
);

select ok(
  exists (
    select 1 from pg_trigger
    where tgrelid = 'public.favorites'::regclass
      and tgname = 'trg_limit_favorite'
      and not tgisinternal
  ),
  'favorite rate limit trigger is installed'
);

select lives_ok(
  $$select public.tx_rate_limit_consume('test_limit', 900000000000091, 2, 3600)$$,
  'first action in a window is allowed'
);

select lives_ok(
  $$select public.tx_rate_limit_consume('test_limit', 900000000000091, 2, 3600)$$,
  'second action within the limit is allowed'
);

select throws_ok(
  $$select public.tx_rate_limit_consume('test_limit', 900000000000091, 2, 3600)$$,
  'TX429',
  'Слишком много действий. Попробуйте позже.',
  'the action over the limit is rejected'
);

select is(
  (select hits from public.api_rate_limits where action_key = 'test_limit' and actor_tid = 900000000000091),
  2,
  'a rejected action does not persist an over-limit counter increment'
);

update public.api_rate_limits
set window_started = now() - interval '2 hours'
where action_key = 'test_limit' and actor_tid = 900000000000091;

select lives_ok(
  $$select public.tx_rate_limit_consume('test_limit', 900000000000091, 2, 3600)$$,
  'an expired window starts a new counter window'
);

select is(
  (select hits from public.api_rate_limits where action_key = 'test_limit' and actor_tid = 900000000000091),
  1,
  'the counter resets to one after the window expires'
);

select lives_ok(
  $$select public.tx_rate_limit_consume('admin_test', 900000000000092, 1, 3600)$$,
  'active master admin bypasses the first action limit'
);

select lives_ok(
  $$select public.tx_rate_limit_consume('admin_test', 900000000000092, 1, 3600)$$,
  'active master admin bypasses repeated action limits'
);

select is(
  (select count(*)::integer from public.api_rate_limits where action_key = 'admin_test' and actor_tid = 900000000000092),
  0,
  'active master admin does not accumulate rate limit counters'
);

select lives_ok(
  $$select public.tx_rate_limit_consume('banned_admin_test', 900000000000093, 1, 3600)$$,
  'banned master admin does not receive the exemption on the first action'
);

select throws_ok(
  $$select public.tx_rate_limit_consume('banned_admin_test', 900000000000093, 1, 3600)$$,
  'TX429',
  'Слишком много действий. Попробуйте позже.',
  'banned master admin is subject to the configured limit'
);

select is(
  (select hits from public.api_rate_limits where action_key = 'banned_admin_test' and actor_tid = 900000000000093),
  1,
  'banned master admin counter remains at the allowed limit'
);

select lives_ok(
  $$insert into public.votes (community_id, tid)
    values ((select community_id from rate_limit_test_ids), 900000000000091)$$,
  'a new vote is inserted'
);

select lives_ok(
  $$insert into public.votes (community_id, tid)
    values ((select community_id from rate_limit_test_ids), 900000000000091)
    on conflict (community_id, tid) do nothing$$,
  'a repeated vote insert is safely ignored'
);

select is(
  (select hits from public.api_rate_limits where action_key = 'vote' and actor_tid = 900000000000091),
  1,
  'repeated insertion of the same vote does not consume another trigger hit'
);

update public.votes
set valid = false, cancel_reason = 'rate limit regression test'
where community_id = (select community_id from rate_limit_test_ids)
  and tid = 900000000000091;

delete from public.api_rate_limits
where action_key = 'vote' and actor_tid = 900000000000091;

select lives_ok(
  $$select public.tx_vote(900000000000091, (select community_id from rate_limit_test_ids))$$,
  'reactivating a cancelled vote succeeds'
);

select is(
  (select hits from public.api_rate_limits where action_key = 'vote' and actor_tid = 900000000000091),
  1,
  'reactivating a cancelled vote consumes the vote rate limit'
);

select is(
  (select valid from public.votes
    where community_id = (select community_id from rate_limit_test_ids)
      and tid = 900000000000091),
  true,
  'reactivated vote becomes valid'
);

select lives_ok(
  $$insert into public.favorites (community_id, tid)
    values ((select community_id from rate_limit_test_ids), 900000000000091)$$,
  'adding a favorite succeeds'
);

select is(
  (select hits from public.api_rate_limits where action_key = 'favorite' and actor_tid = 900000000000091),
  1,
  'adding a favorite consumes one favorite rate limit hit'
);

select lives_ok(
  $$delete from public.favorites
    where community_id = (select community_id from rate_limit_test_ids)
      and tid = 900000000000091$$,
  'removing a favorite succeeds'
);

select is(
  (select hits from public.api_rate_limits where action_key = 'favorite' and actor_tid = 900000000000091),
  2,
  'removing a favorite consumes another favorite rate limit hit'
);

select * from finish();
rollback;
