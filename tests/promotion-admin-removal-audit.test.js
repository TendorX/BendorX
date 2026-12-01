import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('all admin promotion writes use the atomic audited RPCs', async () => {
  const source = await readFile(
    path.join(root, 'supabase/functions/api/handlers/promotions-admin.ts'),
    'utf8',
  );
  const cases = [
    ['promotion_admin_create', 'tx_admin_create_promotion'],
    ['promotion_admin_update', 'tx_admin_update_promotion'],
    ['promotion_remove', 'tx_admin_remove_promotion'],
  ];
  for (const [action, rpc] of cases) {
    const match = source.match(new RegExp('case "' + action + '": \\{([\\s\\S]*?)\\n\\s*break;\\n\\s*\\}'));
    assert.ok(match, action + ' action must exist');
    assert.ok(match[1].includes('rpc("' + rpc + '"'), action + ' must use ' + rpc);
  }
});

test('admin promotion RPCs lock actor authorization and write audit records in the same transaction', async () => {
  const sql = await readFile(
    path.join(root, 'supabase/migrations/20261202000000_audit_admin_promotion_removal.sql'),
    'utf8',
  );
  for (const name of ['tx_admin_create_promotion', 'tx_admin_update_promotion', 'tx_admin_remove_promotion']) {
    const start = sql.indexOf('CREATE OR REPLACE FUNCTION public.' + name);
    assert.notEqual(start, -1, name + ' function must exist');
    const end = sql.indexOf('$function$;', start);
    const fn = sql.slice(start, end);
    assert.match(fn, /role IN \\('master_admin', 'admin'\\)/);
    assert.match(fn, /AND NOT banned[\\s\\S]*FOR UPDATE/);
    assert.ok(fn.indexOf('FOR UPDATE;') < fn.indexOf('INSERT INTO public.audit_log'));
    assert.ok(fn.includes('promotion_'));
    assert.ok(fn.includes('INSERT INTO public.audit_log'));
  }
  assert.match(sql, /REVOKE ALL ON FUNCTION public\\.tx_admin_create_promotion[\\s\\S]*FROM PUBLIC, anon, authenticated/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\\.tx_admin_update_promotion[\\s\\S]*FROM PUBLIC, anon, authenticated/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\\.tx_admin_remove_promotion[\\s\\S]*FROM PUBLIC, anon, authenticated/);
});
