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

test("webhook authentication checks the configured secret locally before parsing updates", async () => {
  const [handler, tokenUtils] = await Promise.all([
    readFile(path.join(root, "supabase/functions/bot-webhook/index.ts"), "utf8"),
    readFile(path.join(root, "supabase/functions/_shared/telegram-bot.ts"), "utf8"),
  ]);
  const authStart = handler.indexOf("getBotTokenForWebhook(receivedSecret)");
  const parseUpdate = handler.indexOf("await req.json()");
  const helperStart = tokenUtils.indexOf("export async function getBotTokenForWebhook");
  const helperEnd = tokenUtils.indexOf("export async function getBotToken()", helperStart);
  const helper = tokenUtils.slice(helperStart, helperEnd);

  assert.ok(authStart >= 0 && parseUpdate > authStart);
  assert.doesNotMatch(handler.slice(handler.indexOf("const receivedSecret"), parseUpdate), /fetch\s*\(/);
  assert.match(handler, /if \(!token\) return new Response\("Unauthorized", \{ status: 401 \}\)/);
  assert.match(helper, /webhookSecret\(token\)/);
  assert.match(helper, /safeEqual\(/);
  assert.doesNotMatch(helper, /fetch\s*\(/, "invalid webhook requests must not call Telegram");
});
