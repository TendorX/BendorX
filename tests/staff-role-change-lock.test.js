import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('staff role changes are serialized to prevent duplicate admin mutations', async () => {
  const source = await readFile(
    path.join(root, 'src/features/admin/useStaffManagement.js'),
    'utf8',
  );

  assert.match(source, /const staffRoleChangeInFlightRef = useRef\(false\)/);
  assert.match(source, /if \(staffRoleChangeInFlightRef\.current\) return/);
  assert.match(source, /staffRoleChangeInFlightRef\.current = true/);
  assert.match(source, /staffRoleChangeInFlightRef\.current = false/);
  assert.match(source, /finally \{[\s\S]*staffRoleChangeInFlightRef\.current = false;[\s\S]*setStaffSaving\(false\)/);
});
