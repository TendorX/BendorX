import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('owner verification authorizes, updates, and audits atomically', async () => {
  const migration = await readFile(
    path.join(root, 'supabase/migrations/20261201230000_atomic_owner_verification.sql'),
    'utf8',
  );
  const handler = await readFile(
    path.join(root, 'supabase/functions/api/handlers/community-admin-profile.ts'),
    'utf8',
  );

  assert.match(migration, /security definer[\\s\\S]*set search_path = ''/i);
  assert.match(migration, /role in \\('master_admin', 'admin'\\)[\\s\\S]*not banned[\\s\\S]*for update/i);
  assert.match(migration, /from public\\.communities[\\s\\S]*where id = p_community_id[\\s\\S]*for update/i);
  assert.match(migration, /update public\\.communities[\\s\\S]*set owner_verified = coalesce\\(p_verified, false\\)/i);
  assert.match(migration, /insert into public\\.audit_log[\\s\\S]*community_owner_verified/i);
  assert.match(migration, /revoke all on function public\\.tx_admin_set_owner_verified[\\s\\S]*grant execute[\\s\\S]*to service_role/i);

  const action = handler.slice(
    handler.indexOf('case "admin_set_owner_verified"'),
    handler.indexOf('case "admin_community_insights"'),
  );
  assert.match(action, /rpc\\("tx_admin_set_owner_verified"/);
  assert.doesNotMatch(action, /from\\("profiles"\\)|from\\("communities"\\)/);
});
