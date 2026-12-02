import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('community submission locks the profile before deciding direct approval', async () => {
  const migration = await readFile(
    path.join(root, 'supabase/migrations/20261202084229_lock_submission_role_check.sql'),
    'utf8',
  );

  assert.match(migration, /security definer[\s\S]*set search_path to ''/i);
  assert.match(
    migration,
    /select \* into v_profile[\s\S]*from public\.profiles[\s\S]*where tid = p_tid[\s\S]*for update/i,
  );
  assert.match(migration, /if not found or coalesce\(v_profile\.banned, true\)/i);
  assert.match(migration, /when v_profile\.role in \('master_admin', 'admin'\) then 'approved'/i);
  assert.doesNotMatch(migration, /select 1 from public\.profiles[\s\S]*role in \('master_admin', 'admin'\)/i);

  const lock = migration.indexOf('for update');
  const insert = migration.indexOf('insert into public.communities');
  assert.ok(lock >= 0 && lock < insert, 'role eligibility must be locked before community insertion');
});
