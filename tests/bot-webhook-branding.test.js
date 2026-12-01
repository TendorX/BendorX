import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("Telegram welcome message uses the official Bendor-X brand", async () => {
  const source = await readFile(
    path.join(root, "supabase/functions/bot-webhook/index.ts"),
    "utf8",
  );

  assert.match(source, /Добро пожаловать в Bendor-X!/);
  assert.doesNotMatch(source, /Добро пожаловать в Bender X!/);
});
