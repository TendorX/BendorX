import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('promotion Telegram preview ignores superseded requests', async () => {
  const source = await readFile(
    path.join(root, 'src/features/promotions/usePromotionManagement.js'),
    'utf8',
  );

  assert.match(source, /const promotionPreviewRequestIdRef = useRef\(0\)/);
  assert.match(source, /const requestId = \+\+promotionPreviewRequestIdRef\.current/);
  assert.match(source, /if \(requestId !== promotionPreviewRequestIdRef\.current\) return;/);
  assert.match(source, /if \(requestId === promotionPreviewRequestIdRef\.current\) setPromotionPreviewLoading\(false\)/);
  assert.match(source, /if \(requestId === promotionPreviewRequestIdRef\.current\) \{\s+notify\(/);
});
