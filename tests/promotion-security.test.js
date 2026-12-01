import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("promotion removal uses the database RPC that serializes admin authorization", async () => {
  const source = await readFile(
    path.join(root, "supabase/functions/api/handlers/promotions-admin.ts"),
    "utf8",
  );
  const match = source.match(/case "promotion_remove": \{([\s\S]*?)\n\s*break;\n\s*\}/);

  assert.ok(match, "promotion removal action must exist");
  assert.match(match[1], /rpc\("tx_admin_remove_promotion"/);
  assert.match(match[1], /p_actor: tid/);
  assert.match(match[1], /p_promotion_id: promotionId/);
  assert.doesNotMatch(match[1], /\.from\("promotions"\)\.delete\(\)/);
});
