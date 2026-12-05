import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('promotion invoice creation has a synchronous duplicate-submit guard', async () => {
  const source = await readFile(
    path.join(root, 'src/features/promotions/usePromotionManagement.js'),
    'utf8',
  );

  assert.match(source, /const promotionPurchaseInFlightRef = useRef\(false\)/);
  assert.match(source, /if \(promotionPurchaseInFlightRef\.current\) return;/);
  assert.match(source, /promotionPurchaseInFlightRef\.current = true;[\s\S]*?setPromotionPurchasing\(true\)/);
  assert.match(source, /let waitingForInvoiceResult = false/);
  assert.match(source, /waitingForInvoiceResult = true;\\s*tg\\.openInvoice/);
  assert.match(source, /finally \\{[\\s\\S]*?waitingForInvoiceResult = false;[\\s\\S]*?promotionPurchaseInFlightRef\\.current = false;[\\s\\S]*?setPromotionPurchasing\\(false\\);[\\s\\S]*?\\}\\);/);
  assert.match(source, /if \\(!waitingForInvoiceResult\\) \\{[\\s\\S]*?promotionPurchaseInFlightRef\\.current = false;/);
});
