BEGIN;
ALTER TABLE private.promotion_payment_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.promotion_payment_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.promotion_payment_outbox ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA private FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.tx_promotion_payment_success(
  p_invoice_payload text,
  p_tid bigint,
  p_amount integer,
  p_currency text,
  p_charge_id text,
  p_buyer_chat_id text,
  p_admin_chat_id text,
  p_buyer_name text,
  p_buyer_username text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ledger private.promotion_payment_ledger%ROWTYPE;
  v_promotion public.promotions%ROWTYPE;
  v_community public.communities%ROWTYPE;
  v_event_id bigint;
BEGIN
  IF p_invoice_payload IS NULL OR p_invoice_payload = ''
     OR p_tid IS NULL OR p_tid <= 0
     OR p_amount IS NULL OR p_amount < 0
     OR p_currency IS NULL OR p_charge_id IS NULL OR p_charge_id = '' THEN
    RAISE EXCEPTION 'Invalid successful payment update';
  END IF;

  INSERT INTO private.promotion_payment_events (
    invoice_payload, telegram_user_id, amount, currency, telegram_payment_charge_id
  ) VALUES (
    p_invoice_payload, p_tid, p_amount, p_currency, p_charge_id
  )
  ON CONFLICT (invoice_payload, telegram_payment_charge_id)
  DO UPDATE SET received_at = now()
  RETURNING id INTO v_event_id;

  SELECT * INTO v_ledger
  FROM private.promotion_payment_ledger
  WHERE invoice_payload = p_invoice_payload
  FOR UPDATE;

  IF NOT FOUND THEN
    BEGIN
      INSERT INTO private.promotion_payment_ledger (
        telegram_user_id, received_amount, currency, invoice_payload,
        telegram_payment_charge_id, payment_state, paid_at
      ) VALUES (
        p_tid, p_amount, p_currency, p_invoice_payload,
        p_charge_id, 'review_required', now()
      );
    EXCEPTION WHEN unique_violation THEN
      UPDATE private.promotion_payment_events
      SET result_state = 'review_required', detail = 'orphan_charge_id_already_seen'
      WHERE id = v_event_id;
      RETURN jsonb_build_object('state', 'review_required', 'reason', 'orphan_charge_id_already_seen');
    END;

    UPDATE private.promotion_payment_events
    SET result_state = 'review_required', detail = 'ledger_entry_missing'
    WHERE id = v_event_id;
    RETURN jsonb_build_object('state', 'review_required', 'reason', 'ledger_entry_missing');
  END IF;

  IF v_ledger.telegram_payment_charge_id IS NOT NULL THEN
    IF v_ledger.telegram_payment_charge_id = p_charge_id THEN
      UPDATE private.promotion_payment_events
      SET result_state = v_ledger.payment_state, detail = 'duplicate_charge'
      WHERE id = v_event_id;
      RETURN jsonb_build_object('state', v_ledger.payment_state, 'duplicate', true);
    END IF;
    -- Preserve the original payment state. The second charge is a separate
    -- conflicting payment that requires manual review; it must not rewrite
    -- the state of the first payment or enter its refund queue.
    UPDATE private.promotion_payment_ledger
    SET conflicting_charge_id = p_charge_id,
        updated_at = now()
    WHERE id = v_ledger.id;
    UPDATE private.promotion_payment_events
    SET result_state = 'review_required', detail = 'charge_id_conflict'
    WHERE id = v_event_id;
    RETURN jsonb_build_object('state', 'review_required', 'reason', 'charge_id_conflict');
  END IF;

  BEGIN
    UPDATE private.promotion_payment_ledger
    SET telegram_payment_charge_id = p_charge_id,
        received_amount = p_amount,
        currency = p_currency,
        paid_at = now(),
        payment_state = CASE
          WHEN telegram_user_id = p_tid AND stars_amount = p_amount AND currency = p_currency
            THEN 'paid_received'
          ELSE 'review_required'
        END,
        updated_at = now()
    WHERE id = v_ledger.id
    RETURNING * INTO v_ledger;
  EXCEPTION WHEN unique_violation THEN
    UPDATE private.promotion_payment_events
    SET result_state = 'review_required', detail = 'charge_id_already_used_by_another_invoice'
    WHERE id = v_event_id;
    RETURN jsonb_build_object('state', 'review_required', 'reason', 'charge_id_already_used');
  END;

  IF v_ledger.payment_state = 'review_required' THEN
    UPDATE private.promotion_payment_events
    SET result_state = 'review_required', detail = 'payment_details_mismatch'
    WHERE id = v_event_id;
    RETURN jsonb_build_object('state', 'review_required', 'reason', 'payment_details_mismatch');
  END IF;

  -- Lock the parent community before its promotion row. Community deletion
  -- cascades to promotions, so this consistent lock order avoids deadlocks.
  SELECT * INTO v_community
  FROM public.communities
  WHERE id = v_ledger.community_id
  FOR UPDATE;

  SELECT * INTO v_promotion
  FROM public.promotions
  WHERE id = v_ledger.promotion_id
  FOR UPDATE;

  IF NOT FOUND OR v_promotion.status <> 'pending' OR v_promotion.expires_at <= now() THEN
    -- Release an expired pending slot immediately; the refund ledger is independent.
    IF v_promotion.id IS NOT NULL AND v_promotion.status = 'pending' THEN
      UPDATE public.promotions
      SET status = 'failed'
      WHERE id = v_promotion.id AND status = 'pending';
    END IF;
    UPDATE private.promotion_payment_ledger
    SET payment_state = 'refund_pending', updated_at = now()
    WHERE id = v_ledger.id;
    UPDATE private.promotion_payment_events
    SET result_state = 'refund_pending', detail = 'promotion_not_pending_or_expired'
    WHERE id = v_event_id;
    RETURN jsonb_build_object('state', 'refund_pending', 'reason', 'promotion_not_pending_or_expired');
  END IF;

  IF v_community.id IS NULL OR v_community.owner_tid <> p_tid
     OR v_community.status <> 'approved' OR v_community.deleted_at IS NOT NULL THEN
    -- A no-longer-eligible community must not keep a paid reservation in a pending slot.
    UPDATE public.promotions
    SET status = 'failed'
    WHERE id = v_promotion.id AND status = 'pending';
    UPDATE private.promotion_payment_ledger
    SET payment_state = 'refund_pending', updated_at = now()
    WHERE id = v_ledger.id;
    UPDATE private.promotion_payment_events
    SET result_state = 'refund_pending', detail = 'community_not_eligible'
    WHERE id = v_event_id;
    RETURN jsonb_build_object('state', 'refund_pending', 'reason', 'community_not_eligible');
  END IF;

  BEGIN
    UPDATE public.promotions
    SET status = 'active',
        telegram_payment_charge_id = p_charge_id,
        paid_at = now(),
        starts_at = now(),
        ends_at = now() + make_interval(days => v_ledger.duration_days)
    WHERE id = v_promotion.id AND status = 'pending';

    IF NOT FOUND THEN
      UPDATE private.promotion_payment_ledger
      SET payment_state = 'refund_pending', updated_at = now()
      WHERE id = v_ledger.id;
      UPDATE private.promotion_payment_events
      SET result_state = 'refund_pending', detail = 'activation_race'
      WHERE id = v_event_id;
      RETURN jsonb_build_object('state', 'refund_pending', 'reason', 'activation_race');
    END IF;
  EXCEPTION WHEN unique_violation THEN
    UPDATE private.promotion_payment_ledger
    SET payment_state = 'review_required', updated_at = now(),
        refund_last_error = 'Charge ID is already linked to another promotion'
    WHERE id = v_ledger.id;
    UPDATE private.promotion_payment_events
    SET result_state = 'review_required', detail = 'charge_id_already_used'
    WHERE id = v_event_id;
    RETURN jsonb_build_object('state', 'review_required', 'reason', 'charge_id_already_used');
  END;

  UPDATE private.promotion_payment_ledger
  SET payment_state = 'activated', updated_at = now()
  WHERE id = v_ledger.id;
  UPDATE private.promotion_payment_events
  SET result_state = 'activated'
  WHERE id = v_event_id;

  IF p_buyer_chat_id IS NOT NULL AND btrim(p_buyer_chat_id) <> '' THEN
    INSERT INTO private.promotion_payment_outbox (event_key, recipient_chat_id, event_type, payload)
    VALUES ('promotion:' || v_ledger.id::text || ':buyer', p_buyer_chat_id, 'buyer_promotion_activated',
      jsonb_build_object('community_title', v_ledger.community_title,
        'duration_days', v_ledger.duration_days,
        'ends_at', now() + make_interval(days => v_ledger.duration_days)))
    ON CONFLICT (event_key) DO NOTHING;
  END IF;

  IF p_admin_chat_id IS NOT NULL AND btrim(p_admin_chat_id) <> '' THEN
    INSERT INTO private.promotion_payment_outbox (event_key, recipient_chat_id, event_type, payload)
    VALUES ('promotion:' || v_ledger.id::text || ':admin', p_admin_chat_id, 'admin_promotion_activated',
      jsonb_build_object('community_title', v_ledger.community_title,
        'community_link', v_ledger.community_link,
        'duration_days', v_ledger.duration_days,
        'amount', p_amount,
        'telegram_user_id', p_tid,
        'buyer_name', coalesce(nullif(p_buyer_name, ''), 'Пользователь Telegram'),
        'buyer_username', coalesce(nullif(p_buyer_username, ''), ''),
        'starts_at', now(),
        'ends_at', now() + make_interval(days => v_ledger.duration_days)))
    ON CONFLICT (event_key) DO NOTHING;
  END IF;

  RETURN jsonb_build_object(
    'state', 'activated', 'promotion_id', v_promotion.id,
    'community_title', v_ledger.community_title,
    'community_link', v_ledger.community_link,
    'duration_days', v_ledger.duration_days,
    'starts_at', now(),
    'ends_at', now() + make_interval(days => v_ledger.duration_days)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.tx_promotion_payment_create(bigint,bigint,integer,integer,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.tx_promotion_payment_invoice_failed(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tx_promotion_payment_create(bigint,bigint,integer,integer,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.tx_promotion_payment_invoice_failed(text) TO service_role;

REVOKE ALL ON FUNCTION public.tx_promotion_payment_success(text,bigint,integer,text,text,text,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tx_promotion_payment_success(text,bigint,integer,text,text,text,text,text,text) TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
