import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('admin community edit authorizes, updates, and audits atomically', async () => {
  const migration = await readFile(
    path.join(root, 'supabase/migrations/20261202084236_atomic_admin_community_edit.sql'),
    'utf8',
  );
  const handler = await readFile(
    path.join(root, 'supabase/functions/api/handlers/community-admin-profile.ts'),
    'utf8',
  );

  assert.match(migration, /security definer[\s\S]*set search_path = ''/i);
  assert.match(migration, /role in \('master_admin', 'admin', 'moderator'\)[\s\S]*not banned[\s\S]*for update/i);
  assert.match(migration, /from public\.communities[\s\S]*where id = p_community_id[\s\S]*for update/i);
  assert.match(migration, /update public\.communities[\s\S]*set title = p_title[\s\S]*returning \* into v_updated/i);
  assert.match(migration, /insert into public\.audit_log[\s\S]*'community_admin_edit'/i);
  assert.match(migration, /revoke all on function public\.tx_admin_edit_community[\s\S]*grant execute[\s\S]*to service_role/i);

  const action = handler.slice(
    handler.indexOf('case "admin_edit_community"'),
    handler.indexOf('default:', handler.indexOf('case "admin_edit_community"')),
  );
  assert.match(action, /rpc\("tx_admin_edit_community"/);
  assert.match(action, /db\.from\("communities"\)[\s\S]*?\.select\("avatar_path"\)/, "read-only current-avatar lookup is allowed for validation");
  assert.doesNotMatch(action, /db\.from\("profiles"\)|db\.from\("audit_log"\)|db\.from\("communities"\)[\s\S]*?\.(?:insert|update|delete)\(/);
  assert.ok(action.indexOf('select("avatar_path")') < action.indexOf('rpc("tx_admin_edit_community"'), "read-only lookup must precede the atomic edit RPC");
  assert.match(action, /changed_fields/);
});
