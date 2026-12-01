import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("promotion removal requires an unbanned admin or master admin", async () => {
  const source = await readFile(
    path.join(root, "supabase/functions/api/handlers/promotions-admin.ts"),
    "utf8",
  );
  const match = source.match(/case "promotion_remove": \{([\s\S]*?)\n\s*break;\n\s*\}/);

  assert.ok(match, "promotion removal action must exist");
  assert.match(match[1], /select\("role,banned"\)/);
  assert.match(match[1], /promotionActor\.banned/);
  assert.match(match[1], /\["master_admin",\s*"admin"\]/);
  assert.match(match[1], /throw new ApiError\(403/);
});
