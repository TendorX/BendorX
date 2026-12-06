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

test('role loss invalidates pending admin and staff requests', async () => {
  const lifecycle = await readFile(
    path.join(root, 'src/features/app/useAppLifecycle.js'),
    'utf8',
  );
  const staff = await readFile(
    path.join(root, 'src/features/admin/useStaffManagement.js'),
    'utf8',
  );

  assert.ok(lifecycle.includes('  }, [isStaff, me?.role, tab, loadAdmin, loadStaff, notify]);'));
  assert.match(lifecycle, /if \(!isStaff \|\| tab === 'admin'\)\s*\{\s*loadAdmin\(\)/);
  assert.match(lifecycle, /else if \(me\?\.role !== 'master_admin'\)\s*\{\s*loadStaff\(\)\.catch/);
  assert.match(staff, /if \(!initData \|\| me\?\.role !== 'master_admin'\) \{\s*staffSearchRequestIdRef\.current \+= 1;\s*staffLoadingRequestIdRef\.current \+= 1;/);
});

test('staff search is blocked and pending loading is invalidated without master role', async () => {
  const staff = await readFile(
    path.join(root, 'src/features/admin/useStaffManagement.js'),
    'utf8',
  );

  assert.match(staff, /const searchStaff = async \(\) => \{\s+if \(!initData \|\| me\?\.role !== 'master_admin'\) \{\s+staffSearchRequestIdRef\.current \+= 1;\s+staffLoadingRequestIdRef\.current \+= 1;\s+setStaffLoading\(false\);\s+return;/);
});
