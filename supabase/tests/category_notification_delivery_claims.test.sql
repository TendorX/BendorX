begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into public.profiles (tid, name, role, banned)
values (930000000000001, 'Notification Claim Test Owner', 'user', false);

insert into public.communities (
  owner_tid, username, link, title, description, kind, status
)
values (
  930000000000001,
  'claimtest930000000000001',
  'https://t.me/claimtest930000000000001',
  'Notification Claim Test Community',
  '',
  'group',
  'approved'
);

select ok(
  (select relrowsecurity from pg_class where oid = 'public.category_notification_deliveries'::regclass),
  'category notification delivery records have RLS enabled'
);

select ok(
  has_function_privilege('service_role', 'public.tx_claim_category_notification_deliveries(bigint,bigint[])', 'EXECUTE'),
  'service_role can execute the delivery claim RPC'
);

select ok(
  not has_function_privilege('anon', 'public.tx_claim_category_notification_deliveries(bigint,bigint[])', 'EXECUTE'),
  'anon cannot execute the delivery claim RPC'
);

select ok(
  not has_function_privilege('authenticated', 'public.tx_claim_category_notification_deliveries(bigint,bigint[])', 'EXECUTE'),
  'authenticated cannot execute the delivery claim RPC'
);

select lives_ok(
  $sql$
    do $test$
    declare
      v_community_id bigint;
      v_count integer;
      v_first_token uuid;
      v_second_token uuid;
      v_sent_at timestamptz;
    begin
      select id into v_community_id
      from public.communities
      where username = 'claimtest930000000000001';

      select count(*) into v_count
      from public.tx_claim_category_notification_deliveries(
        v_community_id,
        array[930000000000011::bigint, 930000000000012::bigint]
      );
      if v_count <> 2 then
        raise exception 'expected two initial claims, got %', v_count;
      end if;

      select claim_token, sent_at into v_first_token, v_sent_at
      from public.category_notification_deliveries
      where community_id = v_community_id and tid = 930000000000011;
      if v_sent_at is not null then
        raise exception 'pending claim incorrectly has sent_at set';
      end if;

      select count(*) into v_count
      from public.tx_claim_category_notification_deliveries(
        v_community_id,
        array[930000000000011::bigint, 930000000000012::bigint]
      );
      if v_count <> 0 then
        raise exception 'concurrent claim unexpectedly returned % rows', v_count;
      end if;

      update public.category_notification_deliveries
      set delivery_state = 'sent', sent_at = now(), claim_token = null
      where community_id = v_community_id and tid = 930000000000012;

      select count(*) into v_count
      from public.tx_claim_category_notification_deliveries(
        v_community_id,
        array[930000000000012::bigint]
      );
      if v_count <> 0 then
        raise exception 'already-sent recipient was claimed again';
      end if;

      delete from public.category_notification_deliveries
      where community_id = v_community_id
        and tid = 930000000000011
        and delivery_state = 'pending';

      select count(*) into v_count
      from public.tx_claim_category_notification_deliveries(
        v_community_id,
        array[930000000000011::bigint]
      );
      if v_count <> 1 then
        raise exception 'released pending claim was not retryable';
      end if;

      select claim_token, sent_at into v_second_token, v_sent_at
      from public.category_notification_deliveries
      where community_id = v_community_id and tid = 930000000000011;
      if v_second_token = v_first_token then
        raise exception 'retry reused the previous claim token';
      end if;
      if v_sent_at is not null then
        raise exception 'retried pending claim incorrectly has sent_at set';
      end if;

      update public.category_notification_deliveries
      set claimed_at = now() - interval '16 minutes'
      where community_id = v_community_id and tid = 930000000000011;

      select count(*) into v_count
      from public.tx_claim_category_notification_deliveries(
        v_community_id,
        array[930000000000011::bigint]
      );
      if v_count <> 1 then
        raise exception 'expired pending claim was not reclaimed';
      end if;

      select claim_token, sent_at into v_first_token, v_sent_at
      from public.category_notification_deliveries
      where community_id = v_community_id and tid = 930000000000011;
      if v_first_token = v_second_token then
        raise exception 'expired claim reused the previous claim token';
      end if;
      if v_sent_at is not null then
        raise exception 'reclaimed pending claim incorrectly has sent_at set';
      end if;
    end
    $test$;
  $sql$,
  'delivery claims prevent concurrent duplicates and support safe release, retry and lease expiry'
);

select throws_ok(
  $$select * from public.tx_claim_category_notification_deliveries(0, array[930000000000011::bigint])$$,
  'P0001',
  'Некорректные параметры резервирования уведомлений',
  'invalid community IDs are rejected'
);

select throws_ok(
  $$select * from public.tx_claim_category_notification_deliveries(1, array[null::bigint])$$,
  'P0001',
  'Некорректные параметры резервирования уведомлений',
  'invalid recipient IDs are rejected'
);

select throws_ok(
  $$select * from public.tx_claim_category_notification_deliveries(1, array(select generate_series(1, 21)::bigint))$$,
  'P0001',
  'Некорректные параметры резервирования уведомлений',
  'batches larger than twenty recipients are rejected'
);

select * from finish();
rollback;
