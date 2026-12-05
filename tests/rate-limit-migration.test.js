import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('rate limit migration restores the production atomic counter contract', async () => {
  const migration = await readFile(
    path.join(root, 'supabase/migrations/20261204165000_restore_api_rate_limit_contract.sql'),
    'utf8',
  );

  assert.match(migration, /create table if not exists public\.api_rate_limits/i);
  assert.match(migration, /primary key \(action_key, actor_tid\)/i);
  assert.match(migration, /on conflict \(action_key, actor_tid\)[\s\S]*?do update set/i);
  assert.match(migration, /public\.api_rate_limits\.hits \+ 1/i);
  assert.match(migration, /role = 'master_admin'[\s\S]*?coalesce\(banned, false\) = false/i);
  assert.match(migration, /errcode = 'TX429'/i);
  assert.match(migration, /set search_path to 'public', 'pg_temp'/i);
  assert.match(migration, /alter table public\.api_rate_limits enable row level security/i);
  assert.match(migration, /revoke all on table public\.api_rate_limits from public, anon, authenticated, service_role/i);
  assert.match(migration, /grant execute on function public\.tx_rate_limit_consume[\s\S]*?to service_role/i);
  assert.match(migration, /create trigger trg_limit_vote[\s\S]*?before insert on public\.votes/i);
  assert.match(migration, /create trigger trg_limit_favorite[\s\S]*?before insert or delete on public\.favorites/i);
});

test('rate limit pgTAP suite covers counters, admin exemption, votes, and favorites', async () => {
  const sql = await readFile(path.join(root, 'supabase/tests/rate_limits.test.sql'), 'utf8');
  assert.match(sql, /select plan\(31\)/i);
  assert.match(sql, /'TX429'/);
  assert.match(sql, /active master admin does not accumulate rate limit counters/i);
  assert.match(sql, /banned master admin is subject to the configured limit/i);
  assert.match(sql, /reactivating a cancelled vote consumes the vote rate limit/i);
  assert.match(sql, /adding a favorite consumes one favorite rate limit hit/i);
  assert.match(sql, /removing a favorite consumes another favorite rate limit hit/i);
});
