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
      PERFORM pg_advisory_xact_lock(72931042);

      -- Админский баннер всегда занимает четвёртую позицию.
      IF TG_OP = 'INSERT'
         AND NEW.status = 'active'
         AND NEW.stars_amount = 0
         AND NEW.invoice_payload LIKE 'bendorx_admin_manual_%' THEN
        IF NOT EXISTS (
          SELECT 1 FROM public.promotions p
          WHERE p.slot_number = 4
            AND p.status IN ('pending', 'active')
        ) THEN
          candidate := 4;
        ELSE
          RAISE EXCEPTION 'PROMOTION_ADMIN_SLOT_OCCUPIED';
        END IF;
      END IF;

      -- При восстановлении возвращаем админский баннер на исходную позицию.
      IF candidate IS NULL
         AND TG_OP = 'UPDATE'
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

      -- Платная реклама сначала занимает позиции 1, 2, 3 и 5.
      -- Четвёртая позиция используется только если там нет админского баннера.
      IF candidate IS NULL THEN
        FOREACH slot_candidate IN ARRAY ARRAY[1, 2, 3, 5, 4]::smallint[] LOOP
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

      -- Если заняты все пять мест, временно заменяем только разрешивший это
      -- админский баннер, находящийся на четвёртой позиции.
      IF candidate IS NULL
         AND TG_OP = 'INSERT'
         AND NEW.status = 'pending'
         AND NEW.stars_amount > 0
         AND NEW.invoice_payload LIKE 'bendorx_promo_%' THEN
        SELECT p.id, p.slot_number
          INTO displaced_id, candidate
        FROM public.promotions p
        WHERE p.status = 'active'
          AND p.slot_number = 4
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
