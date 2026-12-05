import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("category subscription replacement is serialized per authenticated user", async () => {
  const migration = await readFile(
    path.join(root, "supabase/migrations/20261205140000_serialize_category_subscription_saves.sql"),
    "utf8",
  );
  const lockPosition = migration.indexOf("for update;");
  const deletePosition = migration.indexOf("delete from public.category_subscriptions");

  assert.notEqual(lockPosition, -1, "the RPC must lock the user's profile row");
  assert.ok(deletePosition > lockPosition, "the lock must be acquired before replacing subscriptions");
  assert.match(migration, /where p\.tid = p_tid\s+for update;/i);
  assert.match(migration, /if not found then\s+raise exception 'Профиль пользователя не найден'/i);
  assert.match(migration, /grant execute on function public\.tx_save_category_subscriptions\(bigint, integer\[\], integer\[\]\) to service_role/i);
});
