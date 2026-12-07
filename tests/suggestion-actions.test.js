import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('suggestion state is isolated in its feature hook and wired into App', async () => {
  const [state, app] = await Promise.all([
    read('../src/features/suggestions/useSuggestionState.js'),
    read('../src/App.jsx'),
  ]);

  assert.match(state, /useState\(''\)/);
  assert.match(state, /useState\(false\)/);
  assert.match(app, /useSuggestionState/);
  assert.match(app, /const \{ suggestionDraft, setSuggestionDraft, suggestionSending, setSuggestionSending \} = useSuggestionState\(\)/);
  assert.doesNotMatch(app, /const \[suggestionDraft, setSuggestionDraft\] = useState/);
});

test('suggestion submission uses the existing API contract and prevents duplicate sends', async () => {
  const [actions, app] = await Promise.all([
    read('../src/features/suggestions/useSuggestionActions.js'),
    read('../src/App.jsx'),
  ]);

  assert.match(actions, /event\.preventDefault\(\)/);
  assert.match(actions, /suggestionDraft\.trim\(\)/);
  assert.match(actions, /submissionInFlightRef\.current/);
  assert.match(actions, /api\('suggestion_create', \{ message \}\)/);
  assert.match(actions, /setSuggestionDraft\(''\)/);
  assert.match(actions, /setTab\('profile'\)/);
  assert.match(actions, /finally\s*\{[\s\S]*submissionInFlightRef\.current = false;[\s\S]*setSuggestionSending\(false\)/);
  assert.match(app, /useSuggestionActions/);
  assert.match(app, /submitSuggestion: submitImprovementSuggestion/);
  assert.match(app, /submitSuggestion=\{submitImprovementSuggestion\}/);
});
