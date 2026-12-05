// deno-lint-ignore-file no-explicit-any

import { cleanText } from "../../_shared/validation.ts";

/**
 * Best-effort Telegram notifications for users subscribed to the published
 * community's categories. Delivery failures never roll back publication.
 */
export async function sendCategorySubscriptionNotifications(
  db: any,
  verifiedBotToken: string,
  communityId: number,
): Promise<void> {
  try {
    const { data: approvedCommunity, error: approvedLookupError } = await db
      .from("communities")
      .select("id,title,username,kind,category_id,category_ids")
      .eq("id", communityId)
      .eq("status", "approved")
      .is("deleted_at", null)
      .maybeSingle();

    if (approvedLookupError || !approvedCommunity) {
      console.warn(
        "Category notification skipped: approved publication lookup failed",
        approvedLookupError?.code ?? "NOT_FOUND",
      );
      return;
    }

    const categoryIds = [...new Set(
      (Array.isArray(approvedCommunity.category_ids) && approvedCommunity.category_ids.length
        ? approvedCommunity.category_ids
        : approvedCommunity.category_id ? [approvedCommunity.category_id] : [])
        .map((value: unknown) => Number(value))
        .filter((value: number) => Number.isSafeInteger(value) && value > 0),
    )];
    if (!categoryIds.length) return;

    const contentType = approvedCommunity.kind === "bot" ? "bots" : "communities";
    const { data: categoryRows, error: categoryError } = await db
      .from("categories")
      .select("id,title")
      .in("id", categoryIds);

    if (categoryError) {
      console.warn("Category notification category lookup failed", categoryError.code);
      return;
    }

    const categoryTitles = new Map<number, string>(
      (categoryRows || []).map((row: any): [number, string] => [
        Number(row.id),
        cleanText(row.title, 80),
      ]),
    );

    const subscribers: any[] = [];
    for (let offset = 0; offset < 10000; offset += 1000) {
      const { data: page, error: subscriberError } = await db
        .from("category_subscriptions")
        .select("tid,category_id")
        .eq("content_type", contentType)
        .in("category_id", categoryIds)
        .range(offset, offset + 999);

      if (subscriberError) {
        console.warn("Category notification subscriber lookup failed", subscriberError.code);
        return;
      }

      subscribers.push(...(page || []));
      if (!page || page.length < 1000) break;
    }

    const recipients = new Map<number, Set<string>>();
    for (const row of subscribers) {
      const recipientTid = Number(row.tid);
      if (!Number.isSafeInteger(recipientTid) || recipientTid <= 0) continue;
      if (!recipients.has(recipientTid)) recipients.set(recipientTid, new Set());
      const categoryTitle = categoryTitles.get(Number(row.category_id));
      if (categoryTitle) recipients.get(recipientTid)!.add(categoryTitle);
    }
    if (!recipients.size) return;

    const { data: alreadySent, error: sentLookupError } = await db
      .from("category_notification_deliveries")
      .select("tid")
      .eq("community_id", communityId)
      .limit(10000);

    if (sentLookupError) {
      console.warn("Category notification deduplication lookup failed", sentLookupError.code);
    }

    const sentSet = new Set((alreadySent || []).map((row: any) => Number(row.tid)));
    const pendingRecipients = [...recipients.entries()]
      .filter(([recipientTid]) => !sentSet.has(recipientTid));

    const title = cleanText(approvedCommunity.title, 80) || "Новая публикация";
    const username = cleanText(approvedCommunity.username, 40).replace(/^@/, "");
    const kindLabel = contentType === "bots"
      ? "бот"
      : approvedCommunity.kind === "channel" ? "канал" : "канал или чат";
    const telegramUrl = username ? "https://t.me/" + username : "";
    const delivered: number[] = [];

    for (let offset = 0; offset < pendingRecipients.length; offset += 20) {
      const batch = pendingRecipients.slice(offset, offset + 20);
      const results = await Promise.all(batch.map(async ([recipientTid, matchedCategories]) => {
        const categoryList = [...matchedCategories].join(", ");
        const message = [
          contentType === "bots"
            ? "🤖 НОВЫЙ БОТ В BENDOR-X"
            : "🆕 НОВЫЙ КАНАЛ / ЧАТ В BENDOR-X",
          "",
          "В категории " + categoryList + " появился новый проект!",
          "",
          "Название: " + title,
          "Тип: " + kindLabel,
          "Категория: " + categoryList,
          "",
          "Вы подписаны на уведомления об этой тематике.",
        ].join("\n");

        const replyMarkup = {
          inline_keyboard: [[
            { text: "🚀 Открыть Bendor-X", web_app: { url: "https://tendorx.github.io/BendorX/" } },
            ...(telegramUrl ? [{ text: "Открыть Telegram", url: telegramUrl }] : []),
          ]],
        };

        try {
          const telegramResponse = await fetch(
            "https://api.telegram.org/bot" + verifiedBotToken + "/sendMessage",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                chat_id: recipientTid,
                text: message,
                reply_markup: replyMarkup,
                disable_web_page_preview: true,
              }),
            },
          );
          const telegramResult = await telegramResponse.json().catch(() => null);

          if (!telegramResponse.ok || telegramResult?.ok !== true) {
            console.warn("Category subscription Telegram delivery failed", {
              error_code: telegramResult?.error_code ?? telegramResponse.status,
              recipient_tid: recipientTid,
            });
            return null;
          }
          return recipientTid;
        } catch (deliveryError) {
          console.warn("Category subscription Telegram delivery error", {
            recipient_tid: recipientTid,
            error: deliveryError instanceof Error ? deliveryError.message : "unknown",
          });
          return null;
        }
      }));

      delivered.push(...results.filter((value): value is number => Number.isSafeInteger(value)));
    }

    if (delivered.length) {
      const { error: deliverySaveError } = await db
        .from("category_notification_deliveries")
        .upsert(
          delivered.map((recipientTid) => ({ community_id: communityId, tid: recipientTid })),
          { onConflict: "community_id,tid", ignoreDuplicates: true },
        );
      if (deliverySaveError) {
        console.warn("Category notification delivery log save failed", deliverySaveError.code);
      }
    }

    console.info("Category subscription notifications processed", {
      community_id: communityId,
      content_type: contentType,
      recipients: recipients.size,
      delivered: delivered.length,
    });
  } catch (categoryNotificationError) {
    console.error("Category subscription notifications failed", categoryNotificationError);
  }
}
