import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('staff search and list loaders ignore stale responses and loading completions', async () => {
  const source = await readFile(
    path.join(root, 'src/features/admin/useStaffManagement.js'),
    'utf8',
  );

  assert.match(source, /const staffListRequestIdRef = useRef\(0\)/);
  assert.match(source, /const staffSearchRequestIdRef = useRef\(0\)/);
  assert.match(source, /const staffLoadingRequestIdRef = useRef\(0\)/);
  assert.match(source, /if \(requestId === staffListRequestIdRef\.current\) setStaffMembers\(rows \|\| \[\]\)/);
  assert.match(source, /if \(requestId === staffSearchRequestIdRef\.current\) setStaffResult\(result\)/);
  assert.match(source, /if \(requestId === staffSearchRequestIdRef\.current\) notify\(err\.message\)/);
  assert.equal((source.match(/if \(loadingRequestId === staffLoadingRequestIdRef\.current\) setStaffLoading\(false\)/g) || []).length, 2);
});
