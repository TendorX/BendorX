import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readMigration = (name) => readFile(path.join(root, 'supabase/migrations', name), 'utf8');

test('profile role hardening refuses unexpected legacy roles before tightening the constraint', async () => {
  const sql = await readMigration('20261202084151_align_profile_roles.sql');
  const guard = sql.indexOf("where role not in ('user', 'moderator', 'admin', 'master_admin')");
  const drop = sql.indexOf('drop constraint if exists profiles_role_check');
  const add = sql.indexOf('add constraint profiles_role_check');

  assert.ok(guard >= 0 && guard < drop && drop < add);
  assert.match(sql, /check \(role in \('user', 'moderator', 'admin', 'master_admin'\)\)/i);
  assert.match(sql, /role in \('master_admin', 'admin', 'moderator'\)[\s\S]*and not banned/i);
  assert.match(sql, /set search_path = ''/i);
});

test('community report hardening revokes non-DML table privileges from API roles and future postgres tables', async () => {
  const sql = await readMigration('20261202084154_revoke_excess_community_report_privileges.sql');

  assert.match(sql, /revoke truncate, references, trigger, maintain[\s\S]*from anon, authenticated/i);
  assert.match(sql, /alter default privileges for role postgres in schema public[\s\S]*revoke truncate, references, trigger, maintain[\s\S]*from anon, authenticated/i);
  assert.doesNotMatch(sql, /revoke .* from service_role/i);
});

test('public category counts exclude archived communities and pin the definer search path', async () => {
  const sql = await readMigration('20261202084158_harden_tx_categories.sql');

  assert.match(sql, /security definer[\s\S]*set search_path = ''/i);
  assert.match(sql, /where m\.status = 'approved'[\s\S]*and m\.deleted_at is null/i);
  assert.match(sql, /where c\.active/i);
});
