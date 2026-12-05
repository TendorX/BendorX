import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('connected community list ignores stale loads and stale loading completions', async () => {
  const source = await readFile(
    path.join(root, 'src/features/communities/hooks/useAddCommunityFlow.js'),
    'utf8',
  );

  assert.match(source, /const connectedCommunitiesRequestIdRef = useRef\(0\)/);
  assert.match(source, /const requestId = \+\+connectedCommunitiesRequestIdRef\.current/);
  assert.match(source, /if \(requestId !== connectedCommunitiesRequestIdRef\.current\) return;/);
  assert.match(source, /if \(requestId === connectedCommunitiesRequestIdRef\.current\) \{\s+setConnectedCommunitiesLoading\(false\);/);
  assert.match(source, /const selectConnectedCommunity = \(item\) => \{\s+if \(item\?\.status !== 'ready'\) return;\s+connectedCommunitiesRequestIdRef\.current \+= 1;/);
});
