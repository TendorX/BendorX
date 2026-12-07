import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function listSourceFiles(directory) {
  const entries = await readdir(path.join(root, directory), { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const relative = path.posix.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await listSourceFiles(relative));
    else if (/\.(js|jsx)$/.test(entry.name)) files.push(relative);
  }
  return files;
}

test('modular frontend API actions exist in the current main API router', async () => {
  const files = await listSourceFiles('src/features');
  const sources = await Promise.all(files.map(file => readFile(path.join(root, file), 'utf8')));
  const actions = new Set();
  for (const source of sources) {
    for (const match of source.matchAll(/\bapi\s*\(\s*['"]([a-zA-Z0-9_]+)['"]/g)) {
      actions.add(match[1]);
    }
  }

  const router = await readFile(path.join(root, 'supabase/functions/api/index.ts'), 'utf8');
  const missing = [...actions].filter(action =>
    !router.includes('"' + action + '"') && !router.includes("'" + action + "'")
  );

  assert.deepEqual(missing, [], 'Frontend calls unsupported API actions: ' + missing.join(', '));
});
