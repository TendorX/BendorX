import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { normalizeCatalogTotals } from '../src/features/catalog/catalogCounts.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('catalog totals use exact aggregate RPC values', () => {
  assert.deepEqual(
    normalizeCatalogTotals([{ communities: '1250', bots: '42' }]),
    { communities: 1250, bots: 42 },
  );
});

test('catalog totals safely handle empty or malformed RPC results', () => {
  assert.deepEqual(normalizeCatalogTotals(null), { communities: 0, bots: 0 });
  assert.deepEqual(normalizeCatalogTotals([{ communities: null, bots: undefined }]), { communities: 0, bots: 0 });
});

test('catalog fetch sends a server-side kind filter and loads exact totals', async () => {
  const hook = await readFile(path.join(root, 'src/features/catalog/useCatalogData.js'), 'utf8');
  assert.match(hook, /const kind = opts\.kind \?\? \(tab === 'catalog'/);
  assert.match(hook, /p_kind: kind/);
  assert.match(hook, /supabase\.rpc\('tx_catalog_counts'\)/);
  assert.match(hook, /setCatalogTotals\(normalizeCatalogTotals\(totalsResult\.data\)\)/);
  assert.doesNotMatch(hook, /countCatalogKinds/);
});

test('catalog navigation and search pass the selected kind to the server', async () => {
  const page = await readFile(path.join(root, 'src/features/catalog/CatalogPage.jsx'), 'utf8');
  const renderer = await readFile(path.join(root, 'src/features/app/AppScreenRenderer.jsx'), 'utf8');
  const navigation = await readFile(path.join(root, 'src/features/navigation/useSectionNavigation.js'), 'utf8');
  const state = await readFile(path.join(root, 'src/features/catalog/useCatalogState.js'), 'utf8');
  const actions = await readFile(path.join(root, 'src/features/app/useAppFeatureActions.js'), 'utf8');
  assert.match(page, /onSelectCategory\('all', nextType\)/);
  assert.match(page, /onSearchSubmit\(event\.target\.value, catalogType\)/);
  assert.match(page, /onSearchClick\(catalogType\)/);
  assert.match(renderer, /kind: catalogType === 'bots' \? 'bot' : 'community'/);
  assert.match(navigation, /setCatalogType\('communities'\)/);
  assert.match(navigation, /kind: 'community'/);
  assert.match(state, /const \[catalogType, setCatalogType\] = useState\('communities'\)/);
  assert.match(actions, /catalogType: coreState\.catalogType/);
});
