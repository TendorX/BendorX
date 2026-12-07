import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('admin placements use any available slot instead of being pinned to slot four', async () => {
  const sql = await read('../supabase/migrations/20261207124628_fix_admin_promotion_slot_allocation.sql');
  const allocator = sql.slice(
    sql.indexOf('CREATE OR REPLACE FUNCTION public.assign_promotion_slot()'),
    sql.indexOf('$function$;', sql.indexOf('CREATE OR REPLACE FUNCTION public.assign_promotion_slot()')) + '$function$;'.length,
  );

  assert.match(allocator, /pg_advisory_xact_lock\(72931042\)/);
  assert.match(allocator, /ARRAY\[1, 2, 3, 4, 5\]::smallint\[\]/);
  assert.match(allocator, /p\.status IN \('pending', 'active'\)/);
  assert.doesNotMatch(allocator, /PROMOTION_ADMIN_SLOT_OCCUPIED/);
  assert.doesNotMatch(allocator, /candidate\s*:=\s*4/);

  const freeSlotSearch = allocator.indexOf('FOREACH slot_candidate');
  const paidReplacement = allocator.indexOf("NEW.invoice_payload LIKE 'bendorx_promo_%'");
  assert.ok(freeSlotSearch >= 0 && paidReplacement > freeSlotSearch,
    'free slots must be checked before attempting paid replacement');
});

test('only a paid user purchase can replace an opted-in admin banner when all slots are full', async () => {
  const sql = await read('../supabase/migrations/20261207124628_fix_admin_promotion_slot_allocation.sql');
  const allocator = sql.slice(
    sql.indexOf('CREATE OR REPLACE FUNCTION public.assign_promotion_slot()'),
    sql.indexOf('$function$;', sql.indexOf('CREATE OR REPLACE FUNCTION public.assign_promotion_slot()')) + '$function$;'.length,
  );

  assert.match(allocator, /candidate IS NULL[\s\S]*?TG_OP = 'INSERT'[\s\S]*?NEW\.status = 'pending'[\s\S]*?NEW\.stars_amount > 0/);
  assert.match(allocator, /p\.stars_amount = 0/);
  assert.match(allocator, /p\.invoice_payload LIKE 'bendorx_admin_manual_%'/);
  assert.match(allocator, /p\.allow_paid_replacement = true/);
  assert.match(allocator, /ORDER BY p\.created_at ASC, p\.id ASC[\s\S]*?FOR UPDATE SKIP LOCKED/);
  assert.doesNotMatch(allocator, /SELECT[\s\S]*?FROM public\.promotions p[\s\S]*?p\.stars_amount > 0[\s\S]*?allow_paid_replacement/);
});

test('preemption preserves the original slot and restoration metadata for the existing restore trigger', async () => {
  const sql = await read('../supabase/migrations/20261207124628_fix_admin_promotion_slot_allocation.sql');
  const allocator = sql.slice(
    sql.indexOf('CREATE OR REPLACE FUNCTION public.assign_promotion_slot()'),
    sql.indexOf('$function$;', sql.indexOf('CREATE OR REPLACE FUNCTION public.assign_promotion_slot()')) + '$function$;'.length,
  );

  assert.match(allocator, /status = 'preempted'/);
  assert.match(allocator, /return_slot_number = slot_number/);
  assert.match(allocator, /preempted_by_promotion_id = NEW\.id/);
  assert.match(allocator, /preempted_at = now\(\)/);
  assert.match(allocator, /slot_number = NULL/);
  assert.match(allocator, /OLD\.status = 'preempted'[\s\S]*?NEW\.status = 'active'[\s\S]*?NEW\.return_slot_number/);
  assert.match(allocator, /NEW\.return_slot_number := NULL/);
  assert.match(allocator, /NEW\.preempted_by_promotion_id := NULL/);
  assert.match(allocator, /NEW\.preempted_at := NULL/);
});

test('the existing user purchase and admin creation API contracts remain unchanged', async () => {
  const [api, adminActions, composer] = await Promise.all([
    read('../supabase/functions/api/index.ts'),
    read('../src/features/promotions/usePromotionAdminManagement.js'),
    read('../src/components/PromotionComposer.jsx'),
  ]);

  assert.match(api, /case "promotion_admin_create":/);
  assert.match(api, /invoice_payload: "bendorx_admin_manual_"/);
  assert.match(api, /case "promotion_invoice":/);
  assert.match(api, /stars_amount: starsAmount, invoice_payload: invoicePayload, status: "pending"/);
  assert.match(adminActions, /api\('promotion_admin_create', \{[\s\S]*?community_id: Number\(promotionAdminCommunityId\)[\s\S]*?duration_days: Number\(promotionAdminDuration\)/);\n  assert.match(composer, /onClick=\{async\(\)=>\{if\(await createPromotion\(\)\)onClose\(\);\}\}/);
});
