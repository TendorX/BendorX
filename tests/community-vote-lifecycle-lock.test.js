import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('vote and unvote serialize against account bans and community lifecycle changes', async () => {
  const migration = await readFile(
    path.join(root, 'supabase/migrations/20261201235000_serialize_vote_lifecycle_with_community_status.sql'),
    'utf8',
  );

  const vote = migration.slice(
    migration.indexOf('CREATE OR REPLACE FUNCTION public.tx_vote('),
    migration.indexOf('CREATE OR REPLACE FUNCTION public.tx_unvote('),
  );
  const unvote = migration.slice(
    migration.indexOf('CREATE OR REPLACE FUNCTION public.tx_unvote('),
    migration.indexOf('COMMIT;'),
  );

  for (const [name, body] of [['tx_vote', vote], ['tx_unvote', unvote]]) {
    assert.ok(body.length > 0, `${name} definition must exist`);
    assert.match(body, /from public\.profiles p[\s\S]*?and not p\.banned[\s\S]*?for update/i);
    assert.match(body, /if not found then[\s\S]*?using errcode = 'TX001'/i);
    assert.match(body, /from public\.communities c[\s\S]*?status = 'approved'[\s\S]*?deleted_at is null[\s\S]*?for update/i);
    assert.match(body, /if not found then[\s\S]*?using errcode = 'TX002'/i);
    assert.ok(
      body.toLowerCase().indexOf('from public.profiles p') < body.toLowerCase().indexOf('from public.communities c'),
      `${name} must lock the profile before the community`,
    );
    assert.match(body, /security definer/i);
    assert.match(body, /set search_path = ''/i);
  }

  assert.match(vote, /public\.tx_rate_limit_consume\(/);
  assert.match(vote, /insert into public\.notifications/i);
  assert.match(unvote, /set valid = false,[\s\S]*?cancel_reason = 'user_unvote'/i);
});
