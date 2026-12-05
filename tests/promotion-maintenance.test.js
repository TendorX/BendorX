import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFile(path.join(root, file), 'utf8');

test('scheduled promotion maintenance is protected by a short-lived HMAC signature', async () => {
  const source = await read('supabase/functions/promotion-maintenance/index.ts');
  const config = await read('supabase/config.toml');
  const workflow = await read('.github/workflows/refactor-check.yml');
  assert.ok(workflow.includes('supabase/functions/promotion-maintenance/index.ts'), 'CI must type-check the scheduled maintenance entrypoint');
  assert.ok(config.includes('[functions.promotion-maintenance]'));
  assert.ok(config.includes('verify_jwt = false'));
  assert.ok(source.includes('BENDORX_MAINTENANCE_SECRET'));
  assert.ok(source.includes('x-bendorx-timestamp'));
  assert.ok(source.includes('x-bendorx-signature'));
  assert.ok(source.includes('/^\\d{10}$/'));
  assert.ok(source.includes('crypto.subtle.sign'));
  assert.ok(source.includes('5 * 60 * 1000'));
  assert.ok(source.includes('processPromotionRefunds(token)'));
  assert.ok(source.includes('drainPromotionOutbox(token)'));
});
