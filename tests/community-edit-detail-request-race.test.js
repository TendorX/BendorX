import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('community edit detail ignores superseded selections and admin edit invalidates pending detail', async () => {
  const source = await readFile(
    path.join(root, 'src/features/communities/hooks/useCommunityEditFlow.js'),
    'utf8',
  );

  assert.match(source, /const editDetailRequestIdRef = useRef\(0\)/);
  assert.match(source, /const requestId = \+\+editDetailRequestIdRef\.current/);
  assert.match(source, /if \(requestId !== editDetailRequestIdRef\.current\) return;/);
  assert.match(source, /if \(requestId === editDetailRequestIdRef\.current\) \{\s+notify\(/);
  assert.match(source, /const openAdminEdit = \(item\) => \{\s+editDetailRequestIdRef\.current \+= 1;/);
});
