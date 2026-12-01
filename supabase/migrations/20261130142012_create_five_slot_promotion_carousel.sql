
ALTER TABLE public.promotions
  ADD COLUMN IF NOT EXISTS slot_number smallint;

ALTER TABLE public.promotions
  DROP CONSTRAINT IF EXISTS promotions_duration_days_check,
  ADD CONSTRAINT promotions_duration_days_check CHECK (duration_days IN (0, 1, 3, 7)),
  DROP CONSTRAINT IF EXISTS promotions_stars_amount_check,
  ADD CONSTRAINT promotions_stars_amount_check CHECK (stars_amount IN (0, 50, 120, 250)),
  DROP CONSTRAINT IF EXISTS promotions_slot_number_check,
  ADD CONSTRAINT promotions_slot_number_check CHECK (slot_number IS NULL OR slot_number BETWEEN 1 AND 5);

UPDATE public.promotions
SET status = 'expired'
WHERE status = 'active' AND ends_at IS NOT NULL AND ends_at <= now();

WITH ranked AS (
  SELECT id, row_number() OVER (
    ORDER BY CASE WHEN status = 'active' THEN 0 ELSE 1 END, starts_at NULLS LAST, created_at, id
  ) AS slot
  FROM public.promotions
  WHERE status IN ('active', 'pending')
)
UPDATE public.promotions p
SET slot_number = ranked.slot::smallint
FROM ranked
WHERE p.id = ranked.id AND ranked.slot <= 5;

UPDATE public.promotions
SET status = CASE WHEN status = 'pending' THEN 'failed' ELSE 'expired' END,
    slot_number = NULL
WHERE status IN ('active', 'pending') AND slot_number IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS promotions_reserved_slot_unique
  ON public.promotions (slot_number)
  WHERE status IN ('pending', 'active') AND slot_number IS NOT NULL;

CREATE OR REPLACE FUNCTION public.assign_promotion_slot()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  candidate smallint;
BEGIN
  IF NEW.status IN ('pending', 'active') THEN
    IF TG_OP = 'INSERT'
       OR OLD.status NOT IN ('pending', 'active')
       OR NEW.slot_number IS NULL THEN
      PERFORM pg_advisory_xact_lock(72931042);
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
      IF candidate IS NULL THEN
        RAISE EXCEPTION 'PROMOTION_SLOTS_FULL';
      END IF;
      NEW.slot_number := candidate;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS promotions_assign_slot_before_write ON public.promotions;
CREATE TRIGGER promotions_assign_slot_before_write
BEFORE INSERT OR UPDATE OF status, slot_number ON public.promotions
FOR EACH ROW
EXECUTE FUNCTION public.assign_promotion_slot();
