-- Correct the shared allocator so admin-created banners use any free slot.
-- Paid user purchases keep the existing priority: free slot first, then an
-- explicitly replaceable admin banner only when all five slots are occupied.
CREATE OR REPLACE FUNCTION public.assign_promotion_slot()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  candidate smallint;
  displaced_id bigint;
  slot_candidate smallint;
BEGIN
  IF NEW.status IN ('pending', 'active') THEN
    IF TG_OP = 'INSERT'
       OR OLD.status NOT IN ('pending', 'active')
       OR NEW.slot_number IS NULL THEN
      -- Serialize every allocation, including admin inserts and restorations.
      PERFORM pg_advisory_xact_lock(72931042);

      -- A displaced admin banner first tries to reclaim its original slot.
      IF TG_OP = 'UPDATE'
         AND OLD.status = 'preempted'
         AND NEW.status = 'active'
         AND NEW.return_slot_number BETWEEN 1 AND 5
         AND NOT EXISTS (
           SELECT 1
           FROM public.promotions p
           WHERE p.slot_number = NEW.return_slot_number
             AND p.status IN ('pending', 'active')
             AND p.id <> NEW.id
         ) THEN
        candidate := NEW.return_slot_number;
      END IF;

      -- Both admin banners and paid user placements use the first free slot.
      -- No slot is reserved for either type of placement.
      IF candidate IS NULL THEN
        FOREACH slot_candidate IN ARRAY ARRAY[1, 2, 3, 4, 5]::smallint[] LOOP
          IF NOT EXISTS (
            SELECT 1
            FROM public.promotions p
            WHERE p.slot_number = slot_candidate
              AND p.status IN ('pending', 'active')
              AND (TG_OP = 'INSERT' OR p.id <> NEW.id)
          ) THEN
            candidate := slot_candidate;
            EXIT;
          END IF;
        END LOOP;
      END IF;

      -- Only a paid user purchase may temporarily replace an opted-in admin
      -- banner, and only after all five slots have been found occupied.
      IF candidate IS NULL
         AND TG_OP = 'INSERT'
         AND NEW.status = 'pending'
         AND NEW.stars_amount > 0
         AND NEW.invoice_payload LIKE 'bendorx_promo_%' THEN
        SELECT p.id, p.slot_number
          INTO displaced_id, candidate
        FROM public.promotions p
        WHERE p.status = 'active'
          AND p.slot_number IS NOT NULL
          AND p.stars_amount = 0
          AND p.invoice_payload LIKE 'bendorx_admin_manual_%'
          AND p.allow_paid_replacement = true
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

      -- Clear the displacement metadata only after the original banner has
      -- successfully reclaimed a slot.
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

ALTER FUNCTION public.assign_promotion_slot() SET search_path = public, pg_temp;
