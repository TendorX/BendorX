import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { countCatalogKinds } from '../src/features/catalog/catalogCounts.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('catalog totals count unique records instead of summing overlapping categories', () => {
  const rows = [
    { id: 1, kind: 'channel' },
    { id: 1, kind: 'channel' },
    { id: 2, kind: 'bot' },
    { id: 3, kind: 'group' },
    { id: 4, kind: null },
  ];
  assert.deepEqual(countCatalogKinds(rows), { communities: 3, bots: 1 });
});

test('catalog totals safely handle empty or malformed result sets', () => {
  assert.deepEqual(countCatalogKinds(null), { communities: 0, bots: 0 });
  assert.deepEqual(countCatalogKinds([{}, { id: 1, kind: 'bot' }]), { communities: 0, bots: 1 });
});

test('the All category count uses unique catalog totals, not a sum of category counters', async () => {
  const page = await readFile(path.join(root, 'src/features/catalog/CatalogPage.jsx'), 'utf8');
  assert.match(page, /catalogTotals\?\.\[catalogType\]/);
  assert.doesNotMatch(page, /activeCategories\.reduce/);
});

test('catalog totals refresh only from an unfiltered catalog response', async () => {
  const hook = await readFile(path.join(root, 'src/features/catalog/useCatalogData.js'), 'utf8');
  assert.match(hook, /if \(!searchQuery\.trim\(\) && selectedCategory === 'all'\)/);
  assert.match(hook, /setCatalogTotals\(countCatalogKinds\(catalogResult\.data \|\| \[\]\)\)/);
});
