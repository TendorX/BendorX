import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('only the latest support ticket load can update tickets and loading state', async () => {
  const source = await readFile(
    path.join(root, 'src/features/app/useAppDataLoaders.js'),
    'utf8',
  );

  assert.match(source, /const supportTicketsRequestIdRef = useRef\(0\)/);
  assert.match(source, /const requestId = \+\+supportTicketsRequestIdRef\.current/);
  assert.match(source, /if \(requestId !== supportTicketsRequestIdRef\.current\) return;/);
  assert.match(source, /if \(requestId === supportTicketsRequestIdRef\.current\) throw err/);
  assert.match(source, /if \(requestId === supportTicketsRequestIdRef\.current\) setSupportLoading\(false\)/);
});
