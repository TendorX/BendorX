import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('promotion removal delegates to the atomic audited admin RPC', async () => {
  const source = await readFile(
    path.join(root, 'supabase/functions/api/handlers/promotions-admin.ts'),
    'utf8',
  );
  const match = source.match(/case "promotion_remove": \{([\s\S]*?)\n\s*break;\n\s*\}/);
  assert.ok(match, 'promotion removal action must exist');
  assert.match(match[1], /rpc\("tx_admin_remove_promotion"/);
  assert.doesNotMatch(match[1], /\.from\("promotions"\)\.delete\(\)/);
});

test('promotion removal locks admin, writes audit and deletes the row atomically', async () => {
  const sql = await readFile(
    path.join(root, 'supabase/migrations/20261202000000_audit_admin_promotion_removal.sql'),
    'utf8',
  );
  const fn = sql.slice(sql.indexOf('CREATE OR REPLACE FUNCTION public.tx_admin_remove_promotion'));
  assert.match(fn, /role IN \('master_admin', 'admin'\)/);
  assert.match(fn, /AND NOT banned[\s\S]*FOR UPDATE/);
  assert.ok(fn.indexOf('FOR UPDATE;') < fn.indexOf('INSERT INTO public.audit_log'));
  assert.ok(fn.indexOf('INSERT INTO public.audit_log') < fn.indexOf('DELETE FROM public.promotions'));
  assert.match(fn, /'promotion_removed'/);
  assert.match(fn, /'telegram_payment_charge_id'/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.tx_admin_remove_promotion\(bigint, bigint\)[\s\S]*FROM PUBLIC, anon, authenticated/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.tx_admin_remove_promotion\(bigint, bigint\)[\s\S]*TO service_role/);
});
