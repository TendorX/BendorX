import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFile(path.join(root, file), 'utf8');

test('foundation and navigation CSS loads before the remaining stylesheet without duplicate base rules', async () => {
  const entry = await read('src/main.jsx');
  const foundation = await read('src/styles/00-foundation-and-navigation.css');
  const remaining = await read('src/styles.css');

  assert.match(
    entry,
    /import ['"]\.\/styles\/00-foundation-and-navigation\.css['"];\s*import ['"]\.\/styles\.css['"];/,
    'foundation/navigation CSS must load before the remaining stylesheet'
  );

  for (const selector of [':root', '.app-shell', '.topbar']) {
    assert.ok(foundation.includes(selector), 'foundation module is missing ' + selector);
    assert.ok(!remaining.includes(selector), 'remaining stylesheet duplicates ' + selector);
  }
  assert.ok(foundation.includes('.bottom-nav'), 'foundation module must own base navigation styles');

  assert.match(remaining, /\.brand-name/);
  assert.doesNotMatch(remaining, /@import\s+url\(/, 'font import must remain in the foundation module');
});
