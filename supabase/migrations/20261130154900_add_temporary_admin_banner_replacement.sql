
ALTER TABLE public.promotions
  ADD COLUMN IF NOT EXISTS allow_paid_replacement boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS preempted_by_promotion_id bigint,
  ADD COLUMN IF NOT EXISTS return_slot_number smallint,
  ADD COLUMN IF NOT EXISTS preempted_at timestamptz;

ALTER TABLE public.promotions
  DROP CONSTRAINT IF EXISTS promotions_status_check;
ALTER TABLE public.promotions
  ADD CONSTRAINT promotions_status_check
  CHECK (status = ANY (ARRAY['pending'::text, 'active'::text, 'expired'::text, 'failed'::text, 'preempted'::text]));

ALTER TABLE public.promotions
  DROP CONSTRAINT IF EXISTS promotions_return_slot_number_check;
ALTER TABLE public.promotions
  ADD CONSTRAINT promotions_return_slot_number_check
  CHECK (return_slot_number IS NULL OR return_slot_number BETWEEN 1 AND 5);

CREATE INDEX IF NOT EXISTS promotions_preempted_by_idx
  ON public.promotions (preempted_by_promotion_id)
  WHERE status = 'preempted';

CREATE OR REPLACE FUNCTION public.assign_promotion_slot()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  candidate smallint;
  displaced_id bigint;
BEGIN
  IF NEW.status IN ('pending', 'active') THEN
    IF TG_OP = 'INSERT'
       OR OLD.status NOT IN ('pending', 'active')
       OR NEW.slot_number IS NULL THEN
      PERFORM pg_advisory_xact_lock(72931042);

      IF TG_OP = 'UPDATE'
         AND OLD.status = 'preempted'
         AND NEW.status = 'active'
         AND NEW.return_slot_number BETWEEN 1 AND 5
         AND NOT EXISTS (
           SELECT 1 FROM public.promotions p
           WHERE p.slot_number = NEW.return_slot_number
             AND p.status IN ('pending', 'active')
             AND p.id <> NEW.id
         ) THEN
        candidate := NEW.return_slot_number;
      END IF;

      IF candidate IS NULL THEN
        SELECT slot::smallint INTO candidate
        FROM generate_series(1, 5) AS slot
        WHERE NOT EXISTS (
          SELECT 1
          FROM public.promotions p
          WHERE p.slot_number = slot
            AND p.status IN ('pending', 'active')
            AND (TG_OP = 'INSERT' OR p.id <> NEW.id)
        )
        ORDER BY slot
        LIMIT 1;
      END IF;

      IF candidate IS NULL
         AND TG_OP = 'INSERT'
         AND NEW.status = 'pending'
         AND NEW.stars_amount > 0
         AND NEW.invoice_payload LIKE 'bendorx_promo_%' THEN
        SELECT p.id, p.slot_number
          INTO displaced_id, candidate
        FROM public.promotions p
        WHERE p.status = 'active'
          AND p.allow_paid_replacement = true
          AND p.slot_number IS NOT NULL
        ORDER BY p.created_at ASC, p.id ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED;

        IF displaced_id IS NOT NULL THEN
          UPDATE public.promotions
          SET status = 'preempted',
              return_slot_number = slot_number,
              preempted_by_promotion_id = NEW.id,
              preempted_at = now(),
              slot_number = NULL
          WHERE id = displaced_id;
        END IF;
      END IF;

      IF candidate IS NULL THEN
        RAISE EXCEPTION 'PROMOTION_SLOTS_FULL';
      END IF;

      NEW.slot_number := candidate;
      IF TG_OP = 'UPDATE' AND OLD.status = 'preempted' THEN
        NEW.return_slot_number := NULL;
        NEW.preempted_by_promotion_id := NULL;
        NEW.preempted_at := NULL;
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.restore_preempted_promotion()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  finished_promotion_id bigint;
BEGIN
  IF TG_OP = 'DELETE' THEN
    finished_promotion_id := OLD.id;
  ELSIF OLD.status IN ('pending', 'active')
        AND NEW.status IN ('expired', 'failed') THEN
    finished_promotion_id := OLD.id;
  ELSE
    RETURN COALESCE(NEW, OLD);
  END IF;

  PERFORM pg_advisory_xact_lock(72931042);

  UPDATE public.promotions p
  SET status = 'active',
      slot_number = NULL,
      duration_days = CASE
        WHEN p.ends_at IS NULL THEN 0
        ELSE GREATEST(1, CEIL((EXTRACT(EPOCH FROM ((p.ends_at + (now() - p.preempted_at)) - p.starts_at)) / 86400))::integer)
      END,
      ends_at = CASE
        WHEN p.ends_at IS NULL THEN NULL
        ELSE p.ends_at + (now() - p.preempted_at)
      END,
      preempted_by_promotion_id = NULL,
      preempted_at = NULL
  WHERE p.status = 'preempted'
    AND p.preempted_by_promotion_id = finished_promotion_id;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS promotions_restore_preempted_after_finish ON public.promotions;
CREATE TRIGGER promotions_restore_preempted_after_finish
AFTER UPDATE OF status OR DELETE ON public.promotions
FOR EACH ROW
EXECUTE FUNCTION public.restore_preempted_promotion();
