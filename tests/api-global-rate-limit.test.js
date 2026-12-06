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


test('API limits request bodies while streaming instead of buffering an unbounded body', async () => {
  const source = await readFile(path.join(root, 'supabase/functions/api/index.ts'), 'utf8');

  const reader = source.indexOf('async function readLimitedRequestBody');
  const contentLengthGuard = source.indexOf('Number(contentLength) > MAX_REQUEST_BODY_BYTES');
  const streamRead = source.indexOf('await reader.read()', reader);
  const byteGuard = source.indexOf('totalBytes > MAX_REQUEST_BODY_BYTES', streamRead);
  const parser = source.indexOf('JSON.parse(rawBody)');
  const bodyRead = source.indexOf('readLimitedRequestBody(req)');

  assert.ok(reader >= 0, 'bounded request-body reader must exist');
  assert.ok(contentLengthGuard > reader, 'declared oversized bodies must be rejected before reading');
  assert.ok(streamRead > contentLengthGuard, 'body must be consumed as a stream');
  assert.ok(byteGuard > streamRead && byteGuard < parser, 'actual streamed bytes must be capped before JSON parsing');
  assert.ok(bodyRead > 0 && bodyRead < parser, 'API must use the bounded reader before parsing JSON');
  assert.doesNotMatch(source, /const rawBody = await req\.text\(\)/, 'unbounded req.text() must not be used');
});


test('notification polling uses a modest interval and still syncs immediately on return', async () => {
  const source = await readFile(path.join(root, 'src/features/notifications/useNotificationSync.js'), 'utf8');

  assert.match(source, /const NOTIFICATION_SYNC_INTERVAL_MS = 15_000/);
  assert.match(source, /syncNotes\(\);[\s\S]*window\.setInterval\(syncNotes, NOTIFICATION_SYNC_INTERVAL_MS\)/);
  assert.match(source, /window\.addEventListener\('focus', onVisible\)/);
  assert.match(source, /document\.addEventListener\('visibilitychange', onVisible\)/);
  assert.doesNotMatch(source, /setInterval\(syncNotes,\s*2000\)/);
});
