import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('surprise roulette automatically opens the selected Telegram community after reveal', async () => {
  const hook = await readFile(path.join(root, 'src/features/home/useSurpriseDiscovery.js'), 'utf8');
  const home = await readFile(path.join(root, 'src/features/home/HomePage.jsx'), 'utf8');

  assert.match(hook, /if \(surpriseState\.phase !== 'idle'\) return/);
  assert.match(hook, /window\.open\('about:blank', '_blank'\)/);
  assert.match(hook, /winnerIndex = 35/);
  assert.match(hook, /setTimeout\(\(\) => \{[\s\S]*?phase: 'revealed'/);
  assert.match(hook, /surpriseState\.phase !== 'revealed'/);
  assert.match(hook, /tg\?\.openTelegramLink\(link\)/);
  assert.match(hook, /surprisePopupRef\.current\.location\.replace\(link\)/);
  assert.match(hook, /setSurpriseState\(\{ phase: 'idle', item: null, preview: null \}\)/);
  assert.match(home, /onClick=\{startSurprise\}/);
  assert.match(home, /Удиви меня/);
});
