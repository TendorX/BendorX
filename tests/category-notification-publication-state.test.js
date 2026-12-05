import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("category notifications are skipped unless the community is still approved and not deleted", async () => {
  const source = await readFile(path.join(root, "supabase/functions/api/handlers/category-subscription-notifications.ts"), "utf8");
  const lookup = source.slice(source.indexOf('.from("communities")'), source.indexOf("if (approvedLookupError"));
  assert.match(lookup, /\.eq\("id", communityId\)/);
  assert.match(lookup, /\.eq\("status", "approved"\)/);
  assert.match(lookup, /\.is\("deleted_at", null\)/);
  assert.match(source, /if \(approvedLookupError \|\| !approvedCommunity\)\s*\{/);
});
