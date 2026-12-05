import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('admin data loaders ignore responses from superseded refreshes', async () => {
  const source = await readFile(
    path.join(root, 'src/features/app/useAppDataLoaders.js'),
    'utf8',
  );

  assert.match(source, /const loadAdminRequestIdRef = useRef\(0\)/);
  assert.match(source, /const requestId = \+\+loadAdminRequestIdRef\.current/);
  assert.match(source, /const isCurrentRequest = \(\) => requestId === loadAdminRequestIdRef\.current/);
  assert.match(source, /if \(!isCurrentRequest\(\)\) return;/);
  assert.match(source, /if \(isCurrentRequest\(\)\) setAdminItems\(items \|\| \[\]\)/);
  assert.match(source, /\['master_admin', 'admin'\]\.includes\(me\?\.role\) && isCurrentRequest\(\)/);
  assert.match(source, /loadAdminRequestIdRef\.current \+= 1;\s+return;/);
});
