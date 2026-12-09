import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// Source-level regression guard for the single-fetch navigation contract.
const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('catalog is not fetched twice when navigation enters the home tab', async () => {
  const app = await read('../src/App.jsx');

  assert.match(app, /const previousTabRef = useRef\(tab\)/);
  assert.match(
    app,
    /const previousTab = previousTabRef\.current;\s*previousTabRef\.current = tab;\s*if \(tab !== 'home' \|\| previousTab === 'home'\) return;/
  );

  const openHome = app.match(/const openHome = \(\) => \{([\s\S]*?)\n  \};/)?.[1];
  assert.ok(openHome, 'openHome handler must remain present');
  assert.match(openHome, /const wasHome = tab === 'home';/);
  assert.match(openHome, /if \(wasHome\) loadPublic\(/);

  const globalSearch = app.match(/\{searchOpen && <div className="global-search">([\s\S]*?)<\/div>\}/)?.[1];
  assert.ok(globalSearch, 'global search UI must remain present');
  assert.match(globalSearch, /const wasHome=tab==='home';/);
  assert.match(globalSearch, /if\(wasHome\)loadPublic\(/);

  assert.match(app, /await loadPublic\(\);/);
});

test('navigation optimization preserves the existing catalog RPC contract', async () => {
  const app = await read('../src/App.jsx');

  assert.match(app, /supabase\.rpc\('tx_catalog', \{ p_q: q\.trim\(\) \|\| null, p_cat: cat === 'all' \? null : Number\(cat\), p_sort: order, p_limit: 1000 \}\)/);
  assert.match(app, /supabase\.rpc\('tx_categories'\)/);
  assert.match(app, /supabase\.rpc\('tx_media'\)/);
});
