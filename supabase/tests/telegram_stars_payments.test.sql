begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into public.profiles (tid, name, role)
values
  (920000000000021, 'Payment Test Buyer A', 'user'),
  (920000000000022, 'Payment Test Buyer B', 'user');

insert into public.communities (owner_tid, username, link, title, description, kind, status)
values
  (920000000000021, 'payment_test_channel_a', 'https://t.me/payment_test_channel_a', 'Payment Test A', 'Test community A', 'channel', 'approved'),
  (920000000000022, 'payment_test_channel_b', 'https://t.me/payment_test_channel_b', 'Payment Test B', 'Test community B', 'channel', 'approved');

create temporary table payment_test_orders (
  order_key text primary key,
  promotion_id bigint not null,
  slot_number smallint not null
);

select lives_ok(
  $sql$
    DO $test$
    DECLARE
      c1 bigint; c2 bigint; o jsonb; p bigint;
      slot_expired smallint; slot_reused smallint;
      r jsonb; s text; st text; refund record; notification record;
      n integer := 0;
    BEGIN
      SELECT id INTO c1 FROM public.communities WHERE username = 'payment_test_channel_a';
      SELECT id INTO c2 FROM public.communities WHERE username = 'payment_test_channel_b';

      o := public.tx_promotion_payment_create(c1, 920000000000021, 1, 50, 'bendorx_promo_test-activation-00000021');
      p := (o->>'id')::bigint;
      INSERT INTO pg_temp.payment_test_orders VALUES ('activation', p, (o->>'slot_number')::smallint);
      r := public.tx_promotion_payment_success('bendorx_promo_test-activation-00000021', 920000000000021, 50, 'XTR', 'charge_test_activation_21', '920000000000021', '920000000000099', 'Buyer A', 'buyer_a');
      IF r->>'state' <> 'activated' THEN RAISE EXCEPTION 'activation failed: %', r; END IF;
      SELECT status INTO st FROM public.promotions WHERE id = p;
      IF st <> 'active' THEN RAISE EXCEPTION 'promotion did not become active'; END IF;

      r := public.tx_promotion_payment_success('bendorx_promo_test-activation-00000021', 920000000000021, 50, 'XTR', 'charge_test_activation_21', '920000000000021', '920000000000099', 'Buyer A', 'buyer_a');
      IF r->>'duplicate' <> 'true' THEN RAISE EXCEPTION 'duplicate charge was not idempotent: %', r; END IF;
      r := public.tx_promotion_payment_success('bendorx_promo_test-activation-00000021', 920000000000021, 50, 'XTR', 'charge_test_conflict_21', '920000000000021', '920000000000099', 'Buyer A', 'buyer_a');
      IF r->>'reason' <> 'charge_id_conflict' THEN RAISE EXCEPTION 'conflicting charge was not flagged: %', r; END IF;
      SELECT payment_state INTO s FROM private.promotion_payment_ledger WHERE promotion_id = p;
      IF s <> 'activated' THEN RAISE EXCEPTION 'conflicting charge overwrote original payment state'; END IF;

      o := public.tx_promotion_payment_create(c1, 920000000000021, 3, 120, 'bendorx_promo_test-mismatch-00000022');
      p := (o->>'id')::bigint;
      INSERT INTO pg_temp.payment_test_orders VALUES ('mismatch', p, (o->>'slot_number')::smallint);
      r := public.tx_promotion_payment_success('bendorx_promo_test-mismatch-00000022', 920000000000021, 119, 'XTR', 'charge_test_mismatch_22', '920000000000021', NULL, 'Buyer A', 'buyer_a');
      IF r->>'state' <> 'review_required' THEN RAISE EXCEPTION 'amount mismatch was not sent to review: %', r; END IF;

      o := public.tx_promotion_payment_create(c1, 920000000000021, 7, 250, 'bendorx_promo_test-expired-order-00000023');
      p := (o->>'id')::bigint; slot_expired := (o->>'slot_number')::smallint;
      INSERT INTO pg_temp.payment_test_orders VALUES ('expired', p, slot_expired);
      UPDATE public.promotions SET expires_at = now() - interval '1 minute' WHERE id = p;
      r := public.tx_promotion_payment_success('bendorx_promo_test-expired-order-00000023', 920000000000021, 250, 'XTR', 'charge_test_expired_23', '920000000000021', NULL, 'Buyer A', 'buyer_a');
      IF r->>'state' <> 'refund_pending' THEN RAISE EXCEPTION 'expired payment did not enter refund queue: %', r; END IF;
      SELECT status INTO st FROM public.promotions WHERE id = p;
      IF st <> 'failed' THEN RAISE EXCEPTION 'expired reservation still holds its slot: %', st; END IF;

      o := public.tx_promotion_payment_create(c1, 920000000000021, 1, 50, 'bendorx_promo_test-slot-reuse-00000024');
      slot_reused := (o->>'slot_number')::smallint;
      INSERT INTO pg_temp.payment_test_orders VALUES ('slot_reuse', (o->>'id')::bigint, slot_reused);
      IF slot_reused <> slot_expired THEN RAISE EXCEPTION 'released slot % was not reused; got %', slot_expired, slot_reused; END IF;

      o := public.tx_promotion_payment_create(c2, 920000000000022, 1, 50, 'bendorx_promo_test-hidden-community-00000025');
      p := (o->>'id')::bigint;
      INSERT INTO pg_temp.payment_test_orders VALUES ('ineligible', p, (o->>'slot_number')::smallint);
      UPDATE public.communities SET status = 'hidden' WHERE id = c2;
      r := public.tx_promotion_payment_success('bendorx_promo_test-hidden-community-00000025', 920000000000022, 50, 'XTR', 'charge_test_hidden_25', '920000000000022', NULL, 'Buyer B', 'buyer_b');
      IF r->>'state' <> 'refund_pending' THEN RAISE EXCEPTION 'unavailable community payment did not enter refund queue: %', r; END IF;
      SELECT status INTO st FROM public.promotions WHERE id = p;
      IF st <> 'failed' THEN RAISE EXCEPTION 'unavailable community still holds its slot: %', st; END IF;

      o := public.tx_promotion_payment_create(c1, 920000000000021, 3, 120, 'bendorx_promo_test-invoice-failed-00000026');
      p := (o->>'id')::bigint;
      IF NOT public.tx_promotion_payment_invoice_failed('bendorx_promo_test-invoice-failed-00000026') THEN RAISE EXCEPTION 'invoice failure was not recorded'; END IF;
      SELECT status INTO st FROM public.promotions WHERE id = p;
      IF st <> 'failed' THEN RAISE EXCEPTION 'failed invoice did not release slot'; END IF;

      FOR refund IN SELECT * FROM public.tx_promotion_refund_claim(10, 180) LOOP
        n := n + 1;
        IF NOT public.tx_promotion_refund_finish(refund.id, refund.lease_token, 'refunded', NULL) THEN
          RAISE EXCEPTION 'refund finish failed for ledger %', refund.id;
        END IF;
      END LOOP;
      IF n <> 2 THEN RAISE EXCEPTION 'expected two refund claims, got %', n; END IF;
      SELECT count(*) INTO n FROM private.promotion_payment_ledger WHERE payment_state = 'refunded';
      IF n <> 2 THEN RAISE EXCEPTION 'expected two refunded ledger rows, got %', n; END IF;

      SELECT * INTO notification FROM public.tx_promotion_outbox_claim(1, 600);
      IF notification.id IS NULL THEN RAISE EXCEPTION 'outbox claim returned no event'; END IF;
      IF public.tx_promotion_outbox_sent(notification.id, 'wrong-lease-token') THEN RAISE EXCEPTION 'outbox accepted invalid lease token'; END IF;
      IF NOT public.tx_promotion_outbox_failed(notification.id, notification.lease_token, 'synthetic delivery failure') THEN
        RAISE EXCEPTION 'outbox failure transition was not saved';
      END IF;
      SELECT status INTO st FROM private.promotion_payment_outbox WHERE id = notification.id;
      IF st <> 'pending' THEN RAISE EXCEPTION 'failed outbox event was not returned to pending'; END IF;

      n := 0;
      FOR notification IN SELECT * FROM public.tx_promotion_outbox_claim(20, 600) LOOP
        n := n + 1;
        IF NOT public.tx_promotion_outbox_sent(notification.id, notification.lease_token) THEN
          RAISE EXCEPTION 'outbox sent transition failed for event %', notification.id;
        END IF;
      END LOOP;
      IF n <> 3 THEN RAISE EXCEPTION 'expected three remaining outbox events, got %', n; END IF;
    END
    $test$;
  $sql$,
  'Telegram Stars activation, idempotency, mismatch review, refunds, slot release and outbox lifecycle work together'
);

select ok((select relrowsecurity from pg_class where oid = 'private.promotion_payment_ledger'::regclass), 'payment ledger has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'private.promotion_payment_events'::regclass), 'payment events have RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'private.promotion_payment_outbox'::regclass), 'payment outbox has RLS enabled');
select is((select count(*)::integer from pg_policies where schemaname = 'private' and tablename like 'promotion_payment_%'), 0, 'private payment tables expose no RLS policies');
select ok(not has_schema_privilege('anon', 'private', 'USAGE'), 'anon cannot use private schema');
select ok(not has_schema_privilege('authenticated', 'private', 'USAGE'), 'authenticated cannot use private schema');
select ok(not has_schema_privilege('service_role', 'private', 'USAGE'), 'service_role cannot use private schema directly');
select ok(not has_table_privilege('anon', 'private.promotion_payment_ledger', 'SELECT'), 'anon has no direct ledger table access');
select ok(not has_table_privilege('authenticated', 'private.promotion_payment_ledger', 'SELECT'), 'authenticated has no direct ledger table access');
select ok(not has_table_privilege('service_role', 'private.promotion_payment_ledger', 'SELECT'), 'service_role has no direct ledger table access');
select ok(not has_function_privilege('anon', 'public.tx_promotion_payment_success(text,bigint,integer,text,text,text,text,text,text)', 'EXECUTE'), 'anon cannot execute payment settlement RPC');
select ok(not has_function_privilege('authenticated', 'public.tx_promotion_payment_success(text,bigint,integer,text,text,text,text,text,text)', 'EXECUTE'), 'authenticated cannot execute payment settlement RPC');
select ok(has_function_privilege('service_role', 'public.tx_promotion_payment_success(text,bigint,integer,text,text,text,text,text,text)', 'EXECUTE'), 'service_role can execute payment settlement RPC');

select * from finish();
rollback;
