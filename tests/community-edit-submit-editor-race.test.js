import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('a completed edit submission does not close or clear a newer editor', async () => {
  const source = await readFile(
    path.join(root, 'src/features/communities/hooks/useCommunityEditFlow.js'),
    'utf8',
  );

  assert.match(source, /const submittedPublication = editingPublication/);
  assert.match(source, /const editorRequestId = editDetailRequestIdRef\.current/);
  assert.match(source, /const editorIsUnchanged = editorRequestId === editDetailRequestIdRef\.current/);
  assert.match(source, /if \(editorIsUnchanged\) \{[\s\S]*setEditingPublication\(null\);[\s\S]*setEditDraft\(null\)/);
  assert.match(source, /if \(editorIsUnchanged\) \{[\s\S]*setAdminEditReason\(''\);[\s\S]*setDetails\(null\)/);
  assert.doesNotMatch(source, /if \(selectedPublication\?\.id === submittedPublication\.id\)/);
});

test('a completed edit only marks the same publication selected at update time', async () => {
  const source = await readFile(
    path.join(root, 'src/features/communities/hooks/useCommunityEditFlow.js'),
    'utf8',
  );

  assert.match(source, /setSelectedPublication\(current => \([\s\S]*?current && Number\(current\.id\) === Number\(submittedPublication\.id\)[\s\S]*?edit_status: 'pending'/);
  assert.doesNotMatch(source, /if \(selectedPublication\?\.id === submittedPublication\.id\)/);
});
