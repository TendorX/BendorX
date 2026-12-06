import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('initial Home render does not trigger a second catalog load', async () => {
  const source = await readFile(
    path.join(root, 'src/features/navigation/useSectionNavigation.js'),
    'utf8',
  );

  assert.match(source, /const previousTabRef = useRef\(tab\)/);
  assert.match(
    source,
    /const previousTab = previousTabRef\.current;\s*previousTabRef\.current = tab;\s*if \(previousTab === tab \|\| tab !== 'home'\) return;/,
  );
});

test('openHome refreshes directly only when Home is already selected', async () => {
  const source = await readFile(
    path.join(root, 'src/features/navigation/useSectionNavigation.js'),
    'utf8',
  );
  const openHome = source.match(/const openHome = \(\) => \{([\s\S]*?)\n  \};/);

  assert.ok(openHome, 'Home navigation action must exist');
  assert.match(openHome[1], /const alreadyOnHome = tab === 'home'/);
  assert.match(openHome[1], /if \(alreadyOnHome\)\s*\{\s*loadPublic\(/);
  assert.match(openHome[1], /\.catch\(\(err\) => notify\(err\.message\)\)/);
});

test('openCategories keeps its explicit catalog load', async () => {
  const source = await readFile(
    path.join(root, 'src/features/navigation/useSectionNavigation.js'),
    'utf8',
  );
  const openCategories = source.match(/const openCategories = \(\) => \{([\s\S]*?)\n  \};/);

  assert.ok(openCategories, 'Catalog navigation action must exist');
  assert.match(openCategories[1], /setTab\('catalog'\)/);
  assert.match(openCategories[1], /loadPublic\(\{ query: '', category: 'all', sort: 'top' \}\)/);
});
