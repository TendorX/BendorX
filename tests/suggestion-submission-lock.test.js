import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('suggestion submission rejects duplicate in-flight requests', async () => {
  const source = await readFile(path.join(root, 'src/features/suggestions/useSuggestionActions.js'), 'utf8');
  assert.match(source, /const submissionInFlightRef = useRef\(false\)/);
  assert.match(source, /suggestionSending \|\| submissionInFlightRef\.current/);
  assert.match(source, /submissionInFlightRef\.current = true/);
  assert.match(source, /submissionInFlightRef\.current = false/);
});
