import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFile(path.join(root, file), 'utf8');

test('staff list loader is memoized with every value it reads', async () => {
  const source = await read('src/features/admin/useStaffManagement.js');
  assert.match(source, /import \{ useCallback \} from 'react'/);
  assert.match(
    source,
    /const loadStaff = useCallback\(async \(\) =>[\s\S]*?\}, \[api, initData, me\?\.role, setStaffLoading, setStaffMembers\]\);/,
  );
});

test('admin lifecycle effect tracks the callbacks it invokes without depending on the whole profile object', async () => {
  const source = await read('src/features/app/useAppLifecycle.js');
  const effect = source.match(
    /useEffect\(\(\) => \{\n    if \(me && isStaff\)[\s\S]*?\n  \}, \[([^\]]+)\]\);/,
  );
  assert.ok(effect, 'admin lifecycle effect must be present');
  for (const dependency of ['me?.role', 'tab', 'loadAdmin', 'isStaff', 'loadStaff', 'notify']) {
    assert.ok(effect[1].includes(dependency), `missing lifecycle dependency: ${dependency}`);
  }
  assert.doesNotMatch(effect[1], /\bme\b(?!\?\.role)/,
    'avoid depending on the full profile object and reloading admin data for unrelated profile updates');
});
