import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => readFile(path.join(root, file), "utf8");

test("category subscriber notifications are sent for auto-published communities and approved moderation", async () => {
  const create = await read("supabase/functions/api/handlers/community-submission-create.ts");
  const moderation = await read("supabase/functions/api/handlers/moderation-application.ts");

  assert.match(create, /submissionStatus === "approved"[\s\S]*?sendCategorySubscriptionNotifications\(db, verifiedBotToken, communityId\)/);
  assert.match(moderation, /moderationStatus === "approved"[\s\S]*?sendCategorySubscriptionNotifications\(db, verifiedBotToken, applicationId\)/);
  assert.match(create, /category-subscription-notifications\.ts/);
  assert.match(moderation, /category-subscription-notifications\.ts/);
  assert.match(moderation, /moderatedCommunity\.kind === "bot" \? "бот"/);
});

test("category notification delivery is best-effort, category-aware, and atomically claimed", async () => {
  const helper = await read("supabase/functions/api/handlers/category-subscription-notifications.ts");

  assert.match(helper, /\.from\("category_subscriptions"\)/);
  assert.match(helper, /\.from\("category_notification_deliveries"\)/);
  assert.match(helper, /approvedCommunity\.kind === "bot" \? "bots" : "communities"/);
  assert.match(helper, /\.eq\("content_type", contentType\)/);
  assert.match(helper, /tx_claim_category_notification_deliveries/);
  assert.match(helper, /claimByTid\.has\(recipientTid\)/);
  assert.match(helper, /\.eq\("claim_token", claimToken\)/);
  assert.match(helper, /\.join\("\\n"\)/);
  assert.match(helper, /catch \(categoryNotificationError\)/);
  assert.match(helper, /https:\/\/api\.telegram\.org\/bot/);
});
