import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("promotion expiry cleanup checks both database updates and fails closed", async () => {
  const helper = await readFile(
    path.join(root, "supabase/functions/api/handlers/promotions-expiry.ts"),
    "utf8",
  );

  assert.match(helper, /const \{ error: activeError \}/);
  assert.match(helper, /if \(activeError\)[\s\S]*throw new ApiError\(500/);
  assert.match(helper, /const \{ error: pendingError \}/);
  assert.match(helper, /if \(pendingError\)[\s\S]*throw new ApiError\(500/);
});

test("public promotion actions require expiry cleanup before listing or reserving slots", async () => {
  const source = await readFile(
    path.join(root, "supabase/functions/api/handlers/promotions-public.ts"),
    "utf8",
  );

  assert.match(source, /import \{ expirePromotionRecords \} from "\.\/promotions-expiry\.ts"/);
  const listCase = source.match(/case "active_promotions": \{([\s\S]*?)\n\s*break;\n\s*\}/);
  const invoiceCase = source.match(/case "promotion_invoice": \{([\s\S]*?)\n\s*break;\n\s*\}/);
  assert.ok(listCase);
  assert.ok(invoiceCase);
  assert.ok(listCase[1].indexOf("await expirePromotionRecords") < listCase[1].indexOf('.from("promotions")'));
  assert.ok(invoiceCase[1].indexOf("await expirePromotionRecords") < invoiceCase[1].indexOf("tx_promotion_payment_create"));
});

test("admin promotion listing requires expiry cleanup", async () => {
  const source = await readFile(
    path.join(root, "supabase/functions/api/handlers/promotions-admin.ts"),
    "utf8",
  );

  const listCase = source.match(/case "promotion_admin_list": \{([\s\S]*?)\n\s*break;\n\s*\}/);
  assert.ok(listCase);
  assert.match(source, /import \{ expirePromotionRecords \} from "\.\/promotions-expiry\.ts"/);
  assert.ok(listCase[1].indexOf("await expirePromotionRecords") < listCase[1].indexOf('.from("promotions")'));
});

test("admin promotion create and update require expiry cleanup before reading or changing promotions", async () => {
  const source = await readFile(
    path.join(root, "supabase/functions/api/handlers/promotions-admin.ts"),
    "utf8",
  );

  const createCase = source.match(/case "promotion_admin_create": \{([\s\S]*?)\n\s*break;\n\s*\}/);
  const updateCase = source.match(/case "promotion_admin_update": \{([\s\S]*?)\n\s*break;\n\s*\}/);
  assert.ok(createCase);
  assert.ok(updateCase);
  assert.ok(createCase[1].indexOf("await expirePromotionRecords") < createCase[1].indexOf('rpc("tx_admin_create_promotion"'));
  assert.ok(updateCase[1].indexOf("await expirePromotionRecords") < updateCase[1].indexOf('rpc("tx_admin_update_promotion"'));
});


test("admin promotion duration update uses a locked RPC with optimistic concurrency", async () => {
  const source = await readFile(
    path.join(root, "supabase/functions/api/handlers/promotions-admin.ts"),
    "utf8",
  );
  const updateCase = source.match(/case "promotion_admin_update": \{([\s\S]*?)\n\s*break;\n\s*\}/);
  assert.ok(updateCase);
  assert.match(updateCase[1], /rpc\("tx_admin_update_promotion"/);
  assert.match(updateCase[1], /p_expected_duration_days: current\.duration_days/);
  assert.match(updateCase[1], /p_expected_ends_at: current\.ends_at/);
  assert.match(updateCase[1], /p_next_duration_days: nextDurationDays/);
  const sql = await readFile(
    path.join(root, "supabase/migrations/20261202000000_audit_admin_promotion_removal.sql"),
    "utf8",
  );
  const updateRpc = sql.slice(
    sql.indexOf("CREATE OR REPLACE FUNCTION public.tx_admin_update_promotion"),
    sql.indexOf("$function$;", sql.indexOf("CREATE OR REPLACE FUNCTION public.tx_admin_update_promotion")),
  );
  assert.match(updateRpc, /FOR UPDATE/);
  assert.match(updateRpc, /IS DISTINCT FROM p_expected_duration_days/);
  assert.match(updateRpc, /IS DISTINCT FROM p_expected_ends_at/);
  assert.match(updateRpc, /RAISE EXCEPTION[\s\S]*USING ERRCODE = 'TX409'/);
});
