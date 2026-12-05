import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('suggestion API enforces a server-side per-user hourly rate limit before saving', async () => {
  const handler = await readFile(path.join(root, 'supabase/functions/api/handlers/improvement-suggestions.ts'), 'utf8');
  const api = await readFile(path.join(root, 'supabase/functions/api/index.ts'), 'utf8');

  assert.match(handler, /rpc: \(name: string, params: Record<string, unknown>\) => Promise<any>/);
  assert.match(handler, /rpc\("tx_rate_limit_consume", \{[\s\S]*?p_action: "suggestion_create",[\s\S]*?p_limit: 5,[\s\S]*?p_window_seconds: 3600/);
  assert.ok(handler.indexOf('rpc("tx_rate_limit_consume"') < handler.indexOf('.from("improvement_suggestions")'));
  assert.match(api, /handleImprovementSuggestionAction\(body\.action, \{[\s\S]*?rpc,[\s\S]*?sendAdminReport/);
});


test('suggestion message length is capped on the server and in the UI', async () => {
  const handler = await readFile(path.join(root, 'supabase/functions/api/handlers/improvement-suggestions.ts'), 'utf8');
  const page = await readFile(path.join(root, 'src/features/suggestions/SuggestionsPage.jsx'), 'utf8');

  assert.match(handler, /message\.length > 4000/);
  assert.match(handler, /Предложение не должно превышать 4000 символов/);
  assert.ok(page.includes('maxLength={4000}'));
});
