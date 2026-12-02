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
