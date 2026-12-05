import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('promotion list loaders ignore responses from superseded requests', async () => {
  const source = await readFile(
    path.join(root, 'src/features/promotions/usePromotionManagement.js'),
    'utf8',
  );

  assert.match(source, /const promotionsListRequestIdRef = useRef\(0\)/);
  assert.match(source, /const promotionAdminListRequestIdRef = useRef\(0\)/);
  assert.match(source, /const requestId = \+\+promotionsListRequestIdRef\.current/);
  assert.match(source, /if \(requestId === promotionsListRequestIdRef\.current\) setActivePromotions\(rows \|\| \[\]\)/);
  assert.match(source, /const requestId = \+\+promotionAdminListRequestIdRef\.current/);
  assert.match(source, /if \(requestId === promotionAdminListRequestIdRef\.current\) setPromotionAdminRows\(rows \|\| \[\]\)/);
  assert.match(source, /const requestId = \+\+promotionsListRequestIdRef\.current;\s+const rows = await api\('active_promotions'\);\s+if \(requestId === promotionsListRequestIdRef\.current\) \{\s+setActivePromotions\(rows \|\| \[\]\);\s+\}/);
});
