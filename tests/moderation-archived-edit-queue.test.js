import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("archived communities do not leave unreviewable owner edits in moderation queue", async () => {
  const migration = await readFile(
    path.join(root, "supabase/migrations/20261205180000_hide_archived_community_edits_from_queue.sql"),
    "utf8",
  );

  assert.match(migration, /create or replace function public\.tx_edit_queue\(p_actor bigint\)/i);
  assert.match(migration, /where r\.status = 'pending'\s+and c\.deleted_at is null/i);
  assert.match(migration, /revoke all on function public\.tx_edit_queue\(bigint\) from public, anon, authenticated/i);
  assert.match(migration, /grant execute on function public\.tx_edit_queue\(bigint\) to service_role/i);
});
