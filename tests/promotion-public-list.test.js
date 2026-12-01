import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFile(path.join(root, file), 'utf8');

test('public promotion banner fails closed unless its community is approved and not archived', async () => {
  const source = await read('supabase/functions/api/handlers/promotions-public.ts');
  const handler = source.slice(source.indexOf('case "active_promotions"'), source.indexOf('case "promotion_invoice"'));
  assert.match(handler, /community:communities\([^)]*status,deleted_at\)/);
  assert.match(handler, /!row\.community \|\| row\.community\.status !== "approved" \|\| Boolean\(row\.community\.deleted_at\)/);
  assert.match(handler, /Boolean\(row\.community\) && row\.community\.status === "approved" && !row\.community\.deleted_at/);
  assert.match(handler, /\.update\(\{ status: "expired" \}\)/);
});

test('paid promotion invoice can only be created for the owner’s approved community', async () => {
  const source = await read('supabase/functions/api/handlers/promotions-public.ts');
  const handler = source.slice(source.indexOf('case "promotion_invoice"'));
  assert.match(handler, /\.eq\("status", "approved"\)/);
  assert.match(handler, /\.eq\("owner_tid", tid\)/);
  const sql = await read('supabase/migrations/20261201160000_durable_promotion_payment_ledger.sql');
  const create = sql.slice(sql.indexOf('CREATE OR REPLACE FUNCTION public.tx_promotion_payment_create'));
  assert.match(create, /owner_tid = p_tid/);
  assert.match(create, /status = 'approved' AND deleted_at IS NULL/);
  const settle = sql.slice(sql.indexOf('CREATE OR REPLACE FUNCTION public.tx_promotion_payment_success'));
  assert.match(settle, /v_community\.status <> 'approved'/);
  assert.match(settle, /v_community\.deleted_at IS NOT NULL/);
});

test('promotion purchase selector only offers approved non-archived user communities', async () => {
  const source = await read('src/features/promotions/PromotionModals.jsx');
  assert.match(source, /myCommunities\.filter\(item=>item\.status==='approved' && !item\.deleted_at\)/);
  assert.match(source, /item\.status==='approved' && !item\.deleted_at\)/);
});

test('promotion carousel has no fallback that can display an unlinked Telegram channel', async () => {
  const source = await read('src/features/catalog/useCatalogViewData.js');
  assert.match(source, /promotion\.community &&[\s\S]*promotion\.community\.status === 'approved'[\s\S]*!promotion\.community\.deleted_at/);
  assert.doesNotMatch(source, /promotion\.channel_title|is_external_promotion/);
});
