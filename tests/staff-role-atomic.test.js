import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('staff role changes and audit logging are performed by one protected RPC', async () => {
  const migration = await readFile(
    path.join(root, 'supabase/migrations/20261201200000_atomic_staff_role_changes.sql'),
    'utf8',
  );
  const handler = await readFile(
    path.join(root, 'supabase/functions/api/handlers/staff.ts'),
    'utf8',
  );
  const api = await readFile(path.join(root, 'supabase/functions/api/index.ts'), 'utf8');

  assert.match(migration, /role = 'master_admin'[\s\S]*not p\.banned[\s\S]*for update/i);
  assert.match(migration, /where tid = p_target[\s\S]*for update/i);
  assert.match(migration, /v_target\.role = 'master_admin'/i);
  assert.match(migration, /update public\.profiles[\s\S]*insert into public\.audit_log/i);
  assert.match(migration, /revoke all on function public\.tx_staff_set_role[\s\S]*grant execute on function public\.tx_staff_set_role/i);
  assert.match(migration, /notify pgrst, 'reload schema'[\s\S]*commit;/i);
  assert.match(handler, /rpc\("tx_staff_set_role"/);
  assert.doesNotMatch(handler, /case "staff_set_role":[\s\S]*?\.from\("audit_log"\)/);
  assert.match(api, /error\.code === "TX411"[\s\S]*new ApiError\(404/);
});
