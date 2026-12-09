import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// Keep the main feed and catalog on the same browser-native offscreen rendering contract.
const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('home and catalog keep the full ordered community list while deferring offscreen rendering', async () => {
  const [home, catalog, styles] = await Promise.all([
    read('../src/components/HomePage.jsx'),
    read('../src/components/CatalogPage.jsx'),
    read('../src/styles.css'),
  ]);

  assert.match(home, /className="community-list home-community-list"/);
  assert.match(home, /visibleCommunities\.map\(item\s*=>\s*<CommunityCard/);
  assert.match(catalog, /className="community-list categories-community-list"/);
  assert.match(catalog, /visibleItems\.map\(item\s*=>\s*<CommunityCard/);

  assert.match(
    styles,
    /\.home-community-list>\.community-card,\.categories-community-list>\.community-card\{content-visibility:auto;contain-intrinsic-size:auto 136px\}/
  );
});

test('offscreen rendering optimization does not truncate lists or alter vote sorting', async () => {
  const [home, catalog, data] = await Promise.all([
    read('../src/components/HomePage.jsx'),
    read('../src/components/CatalogPage.jsx'),
    read('../src/hooks/useHomeData.js'),
  ]);

  assert.doesNotMatch(home, /visibleCommunities\.slice\(/);
  assert.doesNotMatch(catalog, /visibleItems\.slice\(/);
  assert.match(data, /\.sort\(\(a, b\) => Number\(b\.votes \|\| 0\) - Number\(a\.votes \|\| 0\)\)/);
});
