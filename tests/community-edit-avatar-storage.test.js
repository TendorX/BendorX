import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const readSource = (file) => readFile(path.join(root, file), 'utf8');

test('owner community edit validates uploaded avatar bytes before saving a revision', async () => {
  const source = await readSource('supabase/functions/api/handlers/community-submission-edits.ts');
  const validationIndex = source.indexOf('validateCommunityAvatarObject(db, avatar)');
  const rpcIndex = source.indexOf('rpc("tx_submit_community_edit_with_changes"');
  assert.match(source, /if \(avatar && avatar !== current\.avatar_path\)/);
  assert.ok(validationIndex >= 0, 'owner edit must validate actual Storage object bytes');
  assert.ok(rpcIndex > validationIndex, 'validation must complete before the revision RPC');
  assert.doesNotMatch(source, /\.list\("a\/" \+ tid/);
});

test('admin community edit verifies new avatar bytes but does not revalidate an unchanged path', async () => {
  const source = await readSource('supabase/functions/api/handlers/community-admin-profile.ts');
  const adminEdit = source.slice(source.indexOf('case "admin_edit_community"'));
  const validationIndex = adminEdit.indexOf('validateCommunityAvatarObject(db, avatarPath)');
  const rpcIndex = adminEdit.indexOf('rpc("tx_admin_edit_community"');
  assert.match(adminEdit, /avatarPath && avatarPath\.startsWith\("a\/" \+ tid \+ "\/"\)/);
  assert.match(adminEdit, /if \(avatarPath !== currentCommunity\.avatar_path\)/);
  assert.ok(validationIndex >= 0, 'admin edit must validate the new Storage object');
  assert.ok(rpcIndex > validationIndex, 'validation must complete before the admin edit RPC');
  assert.doesNotMatch(adminEdit, /\.list\("a\/" \+ tid/);
});
