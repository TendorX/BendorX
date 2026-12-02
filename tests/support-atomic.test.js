import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('support workflows use atomic RPCs instead of separate message and ticket writes', async () => {
  const user = await readFile(path.join(root, 'supabase/functions/api/handlers/support-user.ts'), 'utf8');
  const admin = await readFile(path.join(root, 'supabase/functions/api/handlers/support-admin.ts'), 'utf8');

  assert.match(user, /rpc\("tx_support_create"/);
  assert.match(user, /rpc\("tx_support_user_reply"/);
  assert.match(admin, /rpc\("tx_support_admin_reply"/);
  assert.match(admin, /rpc\("tx_support_admin_status"/);
  assert.match(admin, /rpc\("tx_support_admin_mark_read"/);

  const createAction = user.match(/case "support_create": \{([\s\S]*?)\n\s*break;\n\s*\}/)?.[1] ?? '';
  const replyAction = user.match(/case "support_reply": \{([\s\S]*?)\n\s*break;\n\s*\}/)?.[1] ?? '';
  const adminReply = admin.match(/case "support_admin_reply": \{([\s\S]*?)\n\s*break;\n\s*\}/)?.[1] ?? '';
  const adminStatus = admin.match(/case "support_admin_status": \{([\s\S]*?)\n\s*break;\n\s*\}/)?.[1] ?? '';
  const adminMarkRead = admin.match(/case "support_admin_mark_read": \{([\s\S]*?)\n\s*break;\n\s*\}/)?.[1] ?? '';

  for (const action of [createAction, replyAction, adminReply, adminStatus, adminMarkRead]) {
    assert.ok(action.length, 'support action handler must exist');
    assert.doesNotMatch(action, /\.from\("support_(tickets|messages)"\)\s*\.(insert|update|delete)/);
  }
});

test('support SQL RPCs serialize ticket caps and keep message/status writes atomic', async () => {
  const migration = await readFile(
    path.join(root, 'supabase/migrations/20261202084214_atomic_support_workflows.sql'),
    'utf8',
  );
  const api = await readFile(path.join(root, 'supabase/functions/api/index.ts'), 'utf8');

  assert.match(migration, /from public\.profiles p[\s\S]*where p\.tid = p_tid[\s\S]*for update/i);
  assert.equal((migration.match(/select p\.tid into v_actor_tid[\s\S]*?for update/gi) ?? [] ).length, 3,
    'staff reply, status and read-marker RPCs must lock the actor profile');
  assert.match(migration, /select count\(\*\)::integer into v_open_count[\s\S]*v_open_count >= 5/i);
  assert.match(migration, /insert into public\.support_tickets[\s\S]*insert into public\.support_messages/i);
  assert.match(migration, /from public\.support_tickets[\s\S]*for update/i);
  assert.match(migration, /set status = 'open',[\s\S]*closed_at = null/i);
  assert.match(migration, /set status = 'waiting_user'/i);
  assert.match(migration, /v_ticket\.status not in \('resolved', 'closed'\)/i);
  assert.match(migration, /insert into public\.notifications/i);
  assert.match(migration, /set search_path = ''/i);
  assert.match(migration, /revoke all on function public\.tx_support_create[\s\S]*grant execute on function public\.tx_support_create/i);
  assert.match(migration, /using errcode = 'TX410'/i);
  assert.match(migration, /notify pgrst, 'reload schema'/i);
  assert.match(api, /error\.code === "TX410"[\s\S]*new ApiError\(404/);
});

test('user support read marker is updated in one ownership-scoped statement', async () => {
  const user = await readFile(
    path.join(root, 'supabase/functions/api/handlers/support-user.ts'),
    'utf8',
  );
  const action = user.match(/case "support_mark_read": \{([\s\S]*?)\n\s*break;\n\s*\}/)?.[1] ?? '';

  assert.ok(action.length, 'support read-marker action must exist');
  assert.match(action, /\.update\(\{ user_read_at: now \}\)/);
  assert.match(action, /\.eq\("id", ticketId\)[\s\S]*?\.eq\("user_tid", tid\)/);
  assert.match(action, /\.select\("id,user_read_at"\)[\s\S]*?\.maybeSingle\(\)/);
  assert.doesNotMatch(action, /\.select\("id"\)[\s\S]*?\.update\(/);
  assert.match(action, /if \(!ticket\) throw new ApiError\(404/);
});
