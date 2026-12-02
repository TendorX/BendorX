import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('report resolution writes its in-app notification inside the same SQL transaction', async () => {
  const migration = await readFile(
    path.join(root, 'supabase/migrations/20261201210000_lock_staff_authorization_admin_actions.sql'),
    'utf8',
  );
  const handler = await readFile(
    path.join(root, 'supabase/functions/api/handlers/community-reports.ts'),
    'utf8',
  );
  const start = migration.indexOf('CREATE OR REPLACE FUNCTION public.tx_resolve_report');
  const end = migration.indexOf('CREATE OR REPLACE FUNCTION public.tx_review_community_edit', start);
  assert.notEqual(start, -1, 'report resolution RPC must be present');
  assert.notEqual(end, -1, 'report resolution RPC must end before the next function');
  const rpc = migration.slice(start, end);
  const reportUpdate = rpc.indexOf('update public.community_reports');
  const notificationInsert = rpc.indexOf('insert into public.notifications');
  const resultReturn = rpc.indexOf('return jsonb_build_object');

  assert.ok(reportUpdate >= 0, 'report status update must be part of the RPC');
  assert.ok(notificationInsert > reportUpdate, 'notification must be inserted after the report update');
  assert.ok(resultReturn > notificationInsert, 'RPC must return only after the notification insert');
  assert.match(rpc, /v_report\.reporter_tid/);
  assert.match(rpc, /Жалоба принята/);
  assert.match(rpc, /Жалоба отклонена/);
  assert.match(rpc, /Обоснование действия/);
  assert.match(rpc, /Комментарий модератора/);

  assert.doesNotMatch(
    handler,
    /db\.from\("notifications"\)\s*\.insert/,
    'the API handler must not perform a second, non-atomic in-app notification insert',
  );
  assert.match(handler, /api\.telegram\.org\/bot\$\{verifiedBotToken\}\/sendMessage/,
    'Telegram DM remains a best-effort external notification');
});
