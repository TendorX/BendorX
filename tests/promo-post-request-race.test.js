import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('promo post flow ignores responses after switching communities or starting a newer action', async () => {
  const source = await readFile(
    path.join(root, 'src/features/promotions/usePromoPostActions.js'),
    'utf8',
  );

  assert.match(source, /const promoPostRequestIdRef = useRef\(0\)/);
  assert.match(source, /const openPromoPostForCommunity = \(community\) => \{\s+if \(!community\?\.id\) return;\s+promoPostRequestIdRef\.current \+= 1;/);
  assert.match(source, /setPromoPostLoading\(false\);\s+setPromoPostPublishing\(promoPostPublishingInFlightRef\.current\);/);
  assert.match(source, /const requestId = \+\+promoPostRequestIdRef\.current;\s+setPromoPostLoading\(true\)/);
  assert.match(source, /if \(requestId !== promoPostRequestIdRef\.current\) return;\s+const available/);
  assert.match(source, /if \(requestId === promoPostRequestIdRef\.current\) setPromoPostLoading\(false\)/);
  assert.match(source, /if \(requestId !== promoPostRequestIdRef\.current\) return;\s+setPromoPostResult/);
  assert.match(source, /if \(requestId === promoPostRequestIdRef\.current\) setPromoPostPublishing\(false\)/);
});

test('promo post publishing rejects duplicate in-flight sends', async () => {
  const source = await readFile(
    path.join(root, 'src/features/promotions/usePromoPostActions.js'),
    'utf8',
  );

  assert.match(source, /const promoPostPublishingInFlightRef = useRef\(false\)/);
  assert.match(source, /\|\| promoPostPublishingInFlightRef\.current\) return;/);
  assert.match(source, /promoPostPublishingInFlightRef\.current = true;[\s\S]*?setPromoPostPublishing\(true\)/);
  assert.match(source, /finally \{\s*promoPostPublishingInFlightRef\.current = false;\s*if \(requestId === promoPostRequestIdRef\.current\) setPromoPostPublishing\(false\);/);
});

test('reopening the promo post flow preserves the active publishing indicator', async () => {
  const source = await readFile(
    path.join(root, 'src/features/promotions/usePromoPostActions.js'),
    'utf8',
  );

  assert.match(source, /setPromoPostPublishing\(promoPostPublishingInFlightRef\.current\)/);
});
