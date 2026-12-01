import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("welcome webhook always reapplies its secret instead of trusting getWebhookInfo", async () => {
  const source = await readFile(
    path.join(root, "supabase/functions/_shared/telegram-auth.ts"),
    "utf8",
  );
  const handler = source.slice(
    source.indexOf("export async function ensureWelcomeWebhook"),
    source.indexOf("// Проверка подлинности Telegram initData"),
  );

  assert.doesNotMatch(handler, /const infoResponse\s*=\s*await fetch/);
  assert.match(handler, /setWebhook/);
  assert.match(handler, /secret_token:\s*secretToken/);
  assert.match(handler, /drop_pending_updates:\s*false/);
  assert.match(handler, /webhookReadyUntil = Date\.now\(\) \+ 10 \* 60 \* 1000/);
});
