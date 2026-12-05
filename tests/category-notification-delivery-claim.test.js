import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("category notification sends require an atomic per-recipient claim", async () => {
  const helper = await readFile(path.join(root, "supabase/functions/api/handlers/category-subscription-notifications.ts"), "utf8");
  assert.match(helper, /rpc\(\s*"tx_claim_category_notification_deliveries"/);
  assert.match(helper, /claimByTid\.has\(recipientTid\)/);
  assert.match(helper, /\.eq\("claim_token", claimToken\)/);
  assert.match(helper, /\.update\(\{ delivery_state: "sent"/);
  assert.match(helper, /\.delete\(\)[\s\S]*?\.eq\("claim_token", claimToken\)/);
  assert.doesNotMatch(helper, /\.select\("tid"\)[\s\S]*?\.eq\("community_id", communityId\)[\s\S]*?\.limit\(10000\)/);
});

test("delivery claim RPC uses the primary key and expires abandoned claims", async () => {
  const migration = await readFile(path.join(root, "supabase/migrations/20261205160000_atomic_category_notification_claims.sql"), "utf8");
  assert.match(migration, /on conflict on constraint category_notification_deliveries_pkey do update/i);
  assert.match(migration, /delivery_state = 'pending'[\s\S]*?claimed_at < now\(\) - interval '15 minutes'/i);
  assert.match(migration, /gen_random_uuid\(\)/i);
  assert.match(migration, /grant execute on function public\.tx_claim_category_notification_deliveries\(bigint, bigint\[\]\)\s+to service_role/i);
});

test("category subscriber pagination is stable and has no silent 10k cutoff", async () => {
  const helper = await readFile(path.join(root, "supabase/functions/api/handlers/category-subscription-notifications.ts"), "utf8");
  assert.match(helper, /for \(let offset = 0; ; offset \+= 1000\)/);
  assert.match(helper, /\.order\("tid", \{ ascending: true \}\)[\s\S]*?\.order\("category_id", \{ ascending: true \}\)[\s\S]*?\.range\(offset, offset \+ 999\)/);
  assert.match(helper, /if \(!page \|\| page\.length < 1000\) break/);
  assert.doesNotMatch(helper, /offset < 10000/);
});
