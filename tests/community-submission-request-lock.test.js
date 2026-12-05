import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('community submission rejects duplicate in-flight requests', async () => {
  const source = await readFile(path.join(root, 'src/features/communities/hooks/useAddCommunityFlow.js'), 'utf8');
  assert.match(source, /const submitCommunityInFlightRef = useRef\(false\)/);
  assert.match(source, /if \(submitCommunityInFlightRef\.current\) return/);
  assert.match(source, /submitCommunityInFlightRef\.current = true/);
  assert.match(source, /submitCommunityInFlightRef\.current = false/);
});
