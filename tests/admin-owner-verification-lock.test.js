import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('owner verification updates cannot be submitted twice before React rerenders', async () => {
  const source = await readFile(
    path.join(root, 'src/features/admin/useCommunityAdminActions.js'),
    'utf8',
  );

  assert.match(source, /const ownerVerificationInFlightRef = useRef\(false\)/);
  assert.match(source, /ownerVerifiedSaving \|\| ownerVerificationInFlightRef\.current/);
  assert.match(source, /ownerVerificationInFlightRef\.current = true/);
  assert.match(source, /finally \{[\s\S]*ownerVerificationInFlightRef\.current = false;[\s\S]*setOwnerVerifiedSaving\(false\)/);
});
