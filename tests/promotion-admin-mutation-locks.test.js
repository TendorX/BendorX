import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('admin promotion create, update and remove mutations have synchronous duplicate guards', async () => {
  const source = await readFile(
    path.join(root, 'src/features/promotions/usePromotionManagement.js'),
    'utf8',
  );

  assert.match(source, /const promotionAdminCreateInFlightRef = useRef\(false\)/);
  assert.match(source, /if \(promotionAdminCreateInFlightRef\.current\) return false/);
  assert.match(source, /promotionAdminCreateInFlightRef\.current = true/);
  assert.match(source, /promotionAdminCreateInFlightRef\.current = false/);

  assert.match(source, /const promotionAdminUpdateInFlightRef = useRef\(new Set\(\)\)/);
  assert.match(source, /promotionAdminUpdateInFlightRef\.current\.has\(lockKey\)/);
  assert.match(source, /promotionAdminUpdateInFlightRef\.current\.add\(lockKey\)/);
  assert.match(source, /promotionAdminUpdateInFlightRef\.current\.delete\(lockKey\)/);

  assert.match(source, /const promotionAdminRemoveInFlightRef = useRef\(new Set\(\)\)/);
  assert.match(source, /promotionAdminRemoveInFlightRef\.current\.has\(lockKey\)/);
  assert.match(source, /promotionAdminRemoveInFlightRef\.current\.add\(lockKey\)/);
  assert.match(source, /promotionAdminRemoveInFlightRef\.current\.delete\(lockKey\)/);
});
