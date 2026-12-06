import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('community edit avatar lookup handles storage errors and verifies the exact file', async () => {
  const source = await readFile(
    path.join(root, 'supabase/functions/api/handlers/community-submission-edits.ts'),
    'utf8',
  );

  assert.match(source, /if \(found\.error\)[\s\S]*throw new ApiError\(500, "Не удалось проверить загруженное изображение\."\)/);
  assert.match(source, /found\.data\?\.some\(\(file: any\) => file\.name === filename\)/);
  assert.match(source, /throw new ApiError\(400, "Изображение не загружено, попробуйте ещё раз"\)/);
});

test('admin community edit verifies a newly uploaded avatar before saving its path', async () => {
  const source = await readFile(
    path.join(root, 'supabase/functions/api/handlers/community-admin-profile.ts'),
    'utf8',
  );
  const adminEdit = source.slice(source.indexOf('case "admin_edit_community"'));
  const lookupIndex = adminEdit.indexOf('.list("a/" + tid, { search: filename })');
  const rpcIndex = adminEdit.indexOf('rpc("tx_admin_edit_community"');

  assert.match(adminEdit, /avatarPath && avatarPath\.startsWith\("a\/" \+ tid \+ "\/"\)/);
  assert.match(adminEdit, /if \(!\/\^\[0-9a-f-\]\{36\}\\\.jpg\$\/.test\(filename\)\)/);
  assert.match(adminEdit, /if \(avatarLookupError\)[\s\S]*throw new ApiError\(500, "Не удалось проверить загруженное изображение\."\)/);
  assert.match(adminEdit, /uploadedFiles\?\.some\(\(file: any\) => file\.name === filename\)/);
  assert.ok(lookupIndex >= 0, 'admin edit must look up the exact object in Storage');
  assert.ok(rpcIndex > lookupIndex, 'Storage verification must finish before the admin edit RPC');
});
