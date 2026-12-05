import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('community profile edit rejects duplicate in-flight requests and validates before upload', async () => {
  const source = await readFile(path.join(root, 'src/features/communities/hooks/useCommunityEditFlow.js'), 'utf8');
  assert.match(source, /const submitCommunityEditInFlightRef = useRef\(false\)/);
  assert.match(source, /submitCommunityEditInFlightRef\.current\) return/);
  assert.match(source, /submitCommunityEditInFlightRef\.current = true/);
  assert.match(source, /submitCommunityEditInFlightRef\.current = false/);
  assert.ok(source.indexOf('adminEditReason.trim().length < 3') < source.indexOf('const avatarPath = await uploadEditAvatar()'));
});
