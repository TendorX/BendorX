import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("moderation queue uses bounded keyset pages for all three streams", async () => {
  const handler = await readFile(path.join(root, "supabase/functions/api/handlers/moderation-queue.ts"), "utf8");
  const migration = await readFile(path.join(root, "supabase/migrations/20261206130000_moderation_queue_keyset_pagination.sql"), "utf8");
  const loader = await readFile(path.join(root, "src/features/app/useAppDataLoaders.js"), "utf8");
  const queueUi = await readFile(path.join(root, "src/features/admin/AdminModerationQueue.jsx"), "utf8");

  assert.match(handler, /PAGE_SIZE = 50/);
  assert.match(handler, /tx_report_queue_page/);
  assert.match(handler, /tx_queue_page/);
  assert.match(handler, /tx_edit_queue_page/);
  assert.match(handler, /Promise\.all\(/);
  assert.match(handler, /readQueueCursor/);
  assert.match(handler, /BigInt\\(id\\) > 9223372036854775807n/);
  assert.match(handler, /\{ done: true \}/);
  assert.doesNotMatch(handler, /\.range\(|offset \+= 1000/);

  for (const fn of ["tx_queue_page", "tx_edit_queue_page", "tx_report_queue_page"]) {
    assert.match(migration, new RegExp(`create or replace function public\\.${fn}\\(`));
  }
  assert.equal((migration.match(/limit \(p_limit \+ 1\)/g) || []).length, 3);
  assert.match(migration, /\(m\.created_at, m\.id\) < \(p_cursor_created_at, p_cursor_id\)/);
  assert.equal((migration.match(/\(r\.created_at, r\.id\) > \(p_cursor_created_at, p_cursor_id\)/g) || []).length, 2);
  assert.match(migration, /tx_is_staff\(p_actor\)/);
  assert.match(migration, /revoke all on function public\.tx_report_queue_page/);

  assert.match(loader, /api\('queue', \{ cursors \}\)/);
  assert.match(loader, /new Map\(current\.map/);
  assert.match(loader, /setQueueHasMore\(Object\.values/);
  assert.match(queueUi, /Загрузить ещё/);
  assert.match(queueUi, /queueLoadingMore/);
});
