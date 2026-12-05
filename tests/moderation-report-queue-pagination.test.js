import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("moderation report queue paginates all pending reports with stable ordering", async () => {
  const handler = await readFile(path.join(root, "supabase/functions/api/handlers/moderation-queue.ts"), "utf8");
  assert.match(handler, /const reportRows: any\[\] = \[\]/);
  assert.match(handler, /for \(let offset = 0; ; offset \+= 1000\)/);
  assert.match(handler, /\.eq\("status", "pending"\)[\s\S]*?\.order\("created_at", \{ ascending: true \}\)[\s\S]*?\.order\("id", \{ ascending: true \}\)[\s\S]*?\.range\(offset, offset \+ 999\)/);
  assert.match(handler, /reportRows\.push\(\.\.\.\(page \?\? \[\]\)\)/);
  assert.match(handler, /if \(!page \|\| page\.length < 1000\) break/);
  assert.doesNotMatch(handler, /\.limit\(200\)/);
});
