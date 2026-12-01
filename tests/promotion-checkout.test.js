import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('successful pre-checkout extends pending order expiry before approving payment', async () => {
  const source = await readFile(
    path.join(root, 'supabase/functions/bot-webhook/payments.ts'),
    'utf8',
  );

  const handler = source.slice(
    source.indexOf('export async function handlePreCheckout'),
    source.indexOf('export async function handleSuccessfulPayment'),
  );
  const expiryExtension = handler.indexOf('const checkoutExpiresAt');
  const conditionalPatch = handler.indexOf('"PATCH"');
  const approvedResponse = handler.indexOf('answerPreCheckout(token, String(query.id), true)');

  assert.notEqual(expiryExtension, -1, 'checkout must receive a fresh expiry window');
  assert.notEqual(conditionalPatch, -1, 'expiry extension must be persisted');
  assert.ok(conditionalPatch < approvedResponse, 'order expiry must be extended before Telegram approves checkout');
  assert.match(handler, /const checkoutNow = new Date\(\)/);
  assert.match(handler, /status=eq\.pending/);
  assert.match(handler, /deleted_at=is\\.null/, 'pre-checkout must reject soft-deleted communities');
  assert.match(handler, /expires_at=gt\.\$\{encodeURIComponent\(checkoutNow\.toISOString\(\)\)\}/);
  assert.match(handler, /24 \* 60 \* 60 \* 1000/, 'checkout reservation should remain valid for 24 hours');
  assert.match(handler, /if \(!Array\.isArray\(extended\) \|\| !extended\.length\)/);
});
