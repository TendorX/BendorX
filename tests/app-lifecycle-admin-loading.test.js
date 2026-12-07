import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('admin data loads once on entry to the admin tab, not on every navigation', async () => {
  const lifecycle = await readFile(
    path.join(root, 'src/features/app/useAppLifecycle.js'),
    'utf8',
  );
  const screen = await readFile(
    path.join(root, 'src/features/app/AppScreenRenderer.jsx'),
    'utf8',
  );

  assert.match(lifecycle, /if \(!isStaff \|\| tab === 'admin'\)\s*\{\s*loadAdmin\(\)/);
  assert.match(lifecycle, /\}, \[isStaff, me\?\.role, tab, loadAdmin, loadStaff, notify\]\);/);

  const openAdmin = screen.match(/onOpenAdmin=\{\(\) => ([^\n]+)\}/);
  assert.ok(openAdmin, 'profile must expose an admin navigation action');
  assert.match(openAdmin[1], /actions\.setTab\('admin'\)/);
  assert.doesNotMatch(openAdmin[1], /loadAdmin/, 'navigation must not start a duplicate admin load');
});

test('staff list loader has a stable callback identity for lifecycle effect dependencies', async () => {
  const source = await readFile(
    path.join(root, 'src/features/admin/useStaffManagement.js'),
    'utf8',
  );

  assert.match(source, /const loadStaff = useCallback\(async \(\) =>/);
  assert.match(source, /\}, \[api, initData, me\?\.role, setStaffLoading, setStaffMembers\]\);/);
});
