import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = async (file) => readFile(path.join(root, file), 'utf8');

test('community avatar validator downloads the object and checks size and JPEG signature', async () => {
  const helper = await source('supabase/functions/_shared/community-avatar.ts');
  assert.match(helper, /\.from\("community-media"\)\.download\(path\)/);
  assert.match(helper, /MAX_COMMUNITY_AVATAR_BYTES = 8 \* 1024 \* 1024/);
  assert.match(helper, /data\.size < 1 \|\| data\.size > MAX_COMMUNITY_AVATAR_BYTES/);
  assert.match(helper, /data\.type\.trim\(\)\.toLowerCase\(\) !== "image\/jpeg"/);
  assert.match(helper, /data\.slice\(0, 3\)\.arrayBuffer\(\)/);
  assert.match(helper, /0xff, 0xd8, 0xff/);
  assert.match(helper, /String\(error\.statusCode \?\? error\.status \?\? ""\) === "404"/);
});

test('new community submission validates uploaded bytes before the atomic submit RPC', async () => {
  const handler = await source('supabase/functions/api/handlers/community-submission-create.ts');
  const submit = handler.slice(handler.indexOf('case "submit"'), handler.indexOf('// Очередь модерации'));
  const validationIndex = submit.indexOf('validateCommunityAvatarObject(db, avatar)');
  const rpcIndex = submit.indexOf('rpc("tx_submit_multi_complete"');
  assert.ok(validationIndex >= 0);
  assert.ok(rpcIndex > validationIndex);
  assert.match(submit, /new RegExp\("\^a\/" \+ tid/);
});

test('owner edit validates only a newly selected avatar and preserves an unchanged path', async () => {
  const handler = await source('supabase/functions/api/handlers/community-submission-edits.ts');
  const edit = handler.slice(handler.indexOf('case "submit_edit"'));
  const validationIndex = edit.indexOf('validateCommunityAvatarObject(db, avatar)');
  const rpcIndex = edit.indexOf('rpc("tx_submit_community_edit_with_changes"');
  assert.match(edit, /if \(avatar && avatar !== current\.avatar_path\)/);
  assert.ok(validationIndex >= 0);
  assert.ok(rpcIndex > validationIndex);
});

test('admin edit skips an unchanged existing avatar and validates a new admin upload', async () => {
  const handler = await source('supabase/functions/api/handlers/community-admin-profile.ts');
  const edit = handler.slice(handler.indexOf('case "admin_edit_community"'));
  const validationIndex = edit.indexOf('validateCommunityAvatarObject(db, avatarPath)');
  const rpcIndex = edit.indexOf('rpc("tx_admin_edit_community"');
  assert.match(edit, /if \(avatarPath !== currentCommunity\.avatar_path\)/);
  assert.ok(validationIndex >= 0);
  assert.ok(rpcIndex > validationIndex);
});
