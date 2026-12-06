import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('legacy moderation payloads do not report preserved avatar and website as changed', async () => {
  const handler = await readFile(
    path.join(root, 'supabase/functions/api/handlers/moderation-edit.ts'),
    'utf8',
  );

  assert.match(
    handler,
    /const proposedAvatarPath = Object\.prototype\.hasOwnProperty\.call\(proposedEdit, "avatar_path"\)[\s\S]*?: beforeEdit\.avatar_path;/,
  );
  assert.match(
    handler,
    /const proposedWebsiteUrl = Object\.prototype\.hasOwnProperty\.call\(proposedEdit, "website_url"\)[\s\S]*?: beforeEdit\.website_url;/,
  );
});

test('explicit null avatar and website values remain detectable as intentional changes', async () => {
  const handler = await readFile(
    path.join(root, 'supabase/functions/api/handlers/moderation-edit.ts'),
    'utf8',
  );

  assert.match(handler, /String\(beforeEdit\.avatar_path \?\? ""\) !== String\(proposedAvatarPath \?\? ""\)/);
  assert.match(handler, /String\(beforeEdit\.website_url \?\? ""\) !== String\(proposedWebsiteUrl \?\? ""\)/);
});
