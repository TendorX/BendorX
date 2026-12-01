import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const apiPath = path.join(root, 'supabase/functions/api/index.ts');
const handlersPath = path.join(root, 'supabase/functions/api/handlers');

const extractActions = (source) => (
  [...source.matchAll(/case\s+"([^"]+)"/g)].map((match) => match[1])
);

test('API actions are routed exactly once', async () => {
  const apiSource = await readFile(apiPath, 'utf8');
  const routeActions = extractActions(apiSource);

  assert.equal(
    new Set(routeActions).size,
    routeActions.length,
    'API router contains duplicate action cases',
  );

  const handlerFiles = (await readdir(handlersPath)).filter((name) => name.endsWith('.ts'));
  const handlerActions = [];

  for (const fileName of handlerFiles) {
    const source = await readFile(path.join(handlersPath, fileName), 'utf8');
    handlerActions.push(...extractActions(source));
  }

  assert.equal(
    new Set(handlerActions).size,
    handlerActions.length,
    'An action is implemented in more than one domain handler',
  );

  const routeSet = new Set(routeActions);
  const handlerSet = new Set(handlerActions);

  // Subscription check stays in the entry point because it is part of auth gating.
  const unhandled = routeActions.filter((action) => action !== 'check_subscription' && !handlerSet.has(action));
  const unregistered = handlerActions.filter((action) => !routeSet.has(action));

  assert.deepEqual(unhandled, [], 'Some API actions have no domain handler');
  assert.deepEqual(unregistered, [], 'Some domain handlers are not reachable from the API router');
});
