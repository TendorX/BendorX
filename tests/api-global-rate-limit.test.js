import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('API applies a persistent per-account global limit before Telegram membership checks', async () => {
  const source = await readFile(path.join(root, 'supabase/functions/api/index.ts'), 'utf8');

  const auth = source.indexOf('const tid: number = user.id;');
  const database = source.indexOf('const db = createClient(supabaseUrl, serviceKey');
  const limiter = source.indexOf('db.rpc("tx_rate_limit_consume"');
  const membership = source.indexOf('getChatMember?chat_id=%40BendorX');

  assert.ok(auth >= 0 && database > auth, 'database client must be created only after Telegram initData is verified');
  assert.ok(limiter > database, 'global limiter must use the authenticated Telegram identity');
  assert.ok(membership > limiter, 'global limiter must run before the outbound Telegram membership request');
  assert.match(source, /p_action: "api_global",[\s\S]*p_actor: tid,[\s\S]*p_limit: 120,[\s\S]*p_window_seconds: 60/);
  assert.match(source, /globalRateLimitError\.code === "TX429"[\s\S]*new ApiError\(429/);
  assert.match(source, /Global API rate limit check failed/);
});

test('global request throttling does not reintroduce a community submission quota', async () => {
  const source = await readFile(path.join(root, 'supabase/functions/api/index.ts'), 'utf8');
  assert.doesNotMatch(source, /p_action:\s*["'](?:submit|submit_edit)["'][\s\S]{0,160}p_limit/);
});
