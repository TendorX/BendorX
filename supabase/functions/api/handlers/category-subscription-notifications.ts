// deno-lint-ignore-file no-explicit-any

import { cleanText } from "../../_shared/validation.ts";

/**
 * Best-effort Telegram notifications for users subscribed to the published
 * community's categories. Delivery claims prevent concurrent duplicate sends.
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
    for (let offset = 0; ; offset += 1000) {
      const { data: page, error: subscriberError } = await db
        .from("category_subscriptions")
        .select("tid,category_id")
        .eq("content_type", contentType)
        .in("category_id", categoryIds)
        .order("tid", { ascending: true })
        .order("category_id", { ascending: true })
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

    const title = cleanText(approvedCommunity.title, 80) || "Новая публикация";
    const username = cleanText(approvedCommunity.username, 40).replace(/^@/, "");
    const kindLabel = contentType === "bots"
      ? "бот"
      : approvedCommunity.kind === "channel" ? "канал" : "канал или чат";
    const telegramUrl = username ? "https://t.me/" + username : "";
    let deliveredCount = 0;

    for (let offset = 0; offset < recipients.size; offset += 20) {
      const batch = [...recipients.entries()].slice(offset, offset + 20);
      const { data: claims, error: claimError } = await db.rpc(
        "tx_claim_category_notification_deliveries",
        {
          p_community_id: communityId,
          p_tids: batch.map(([recipientTid]) => recipientTid),
        },
      );

      if (claimError) {
        console.warn("Category notification claim failed", claimError.code);
        continue;
      }

      const claimByTid = new Map<number, string>(
        (claims || []).map((claim: any) => [Number(claim.tid), String(claim.claim_token)]),
      );
      const claimedBatch = batch.filter(([recipientTid]) => claimByTid.has(recipientTid));

      const results = await Promise.all(claimedBatch.map(async ([recipientTid, matchedCategories]) => {
        const claimToken = claimByTid.get(recipientTid)!;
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
          const sent = telegramResponse.ok && telegramResult?.ok === true;

          if (sent) {
            const { error: finalizeError } = await db
              .from("category_notification_deliveries")
              .update({ delivery_state: "sent", sent_at: new Date().toISOString(), claim_token: null })
              .eq("community_id", communityId)
              .eq("tid", recipientTid)
              .eq("delivery_state", "pending")
              .eq("claim_token", claimToken);
            if (finalizeError) {
              console.warn("Category notification delivery finalization failed", finalizeError.code);
            }
            return true;
          }

          console.warn("Category subscription Telegram delivery failed", {
            error_code: telegramResult?.error_code ?? telegramResponse.status,
            recipient_tid: recipientTid,
          });
        } catch (deliveryError) {
          console.warn("Category subscription Telegram delivery error", {
            recipient_tid: recipientTid,
            error: deliveryError instanceof Error ? deliveryError.message : "unknown",
          });
        }

        // Release only this invocation's claim so a later attempt can retry.
        const { error: releaseError } = await db
          .from("category_notification_deliveries")
          .delete()
          .eq("community_id", communityId)
          .eq("tid", recipientTid)
          .eq("delivery_state", "pending")
          .eq("claim_token", claimToken);
        if (releaseError) {
          console.warn("Category notification claim release failed", releaseError.code);
        }
        return false;
      }));

      deliveredCount += results.filter(Boolean).length;
    }

    console.info("Category subscription notifications processed", {
      community_id: communityId,
      content_type: contentType,
      recipients: recipients.size,
      delivered: deliveredCount,
    });
  } catch (categoryNotificationError) {
    console.error("Category subscription notifications failed", categoryNotificationError);
  }
}
