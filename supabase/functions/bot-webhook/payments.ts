import { dbRequest } from "../_shared/supabase-rest.ts";
import { telegram } from "../_shared/telegram-bot.ts";

async function answerPreCheckout(token: string, queryId: string, ok: boolean, errorMessage?: string) {
  await telegram(token, "answerPreCheckoutQuery", {
    pre_checkout_query_id: queryId, ok,
    ...(ok ? {} : { error_message: errorMessage || "Не удалось проверить заказ. Создайте новый счёт." }),
  });
}
export async function handlePreCheckout(token: string, query: any) {
  const payload = String(query?.invoice_payload || "");
  const tid = Number(query?.from?.id);
  const amount = Number(query?.total_amount);
  const currency = String(query?.currency || "");
  let order: any = null;
  try {
    if (!payload.startsWith("bendorx_promo_") || !Number.isSafeInteger(tid) || tid <= 0 || currency !== "XTR") {
      await answerPreCheckout(token, String(query.id), false, "Некорректные данные заказа.");
      return;
    }
    const rows = await dbRequest(`promotions?invoice_payload=eq.${encodeURIComponent(payload)}&select=id,community_id,telegram_user_id,duration_days,stars_amount,status,expires_at,slot_number`);
    order = Array.isArray(rows) ? rows[0] : null;
    const now = new Date();
    if (!order || order.status !== "pending" || Number(order.telegram_user_id) !== tid ||
        Number(order.stars_amount) !== amount || !Number.isInteger(Number(order.slot_number)) ||
        Number(order.slot_number) < 1 || Number(order.slot_number) > 5 ||
        new Date(order.expires_at).getTime() <= now.getTime()) {
      await answerPreCheckout(token, String(query.id), false, "Заказ не найден или срок его действия истёк. Создайте новый счёт.");
      return;
    }
    const communities = await dbRequest(`communities?id=eq.${Number(order.community_id)}&owner_tid=eq.${tid}&status=eq.approved&select=id`);
    if (!Array.isArray(communities) || !communities.length) {
      await answerPreCheckout(token, String(query.id), false, "Канал больше не доступен для продвижения.");
      return;
    }

    // Telegram has accepted the checkout flow; keep the reserved slot alive long enough
    // for successful_payment delivery and retries. The conditional expiry filter makes
    // this update race safely with the background expiry cleanup.
    const checkoutNow = new Date();
    const checkoutExpiresAt = new Date(checkoutNow.getTime() + 24 * 60 * 60 * 1000).toISOString();
    const extended = await dbRequest(
      `promotions?id=eq.${Number(order.id)}&status=eq.pending&telegram_user_id=eq.${tid}&expires_at=gt.${encodeURIComponent(checkoutNow.toISOString())}&select=id`,
      "PATCH",
      { expires_at: checkoutExpiresAt },
      "return=representation",
    );
    if (!Array.isArray(extended) || !extended.length) {
      await answerPreCheckout(token, String(query.id), false, "Срок действия заказа истёк. Создайте новый счёт.");
      return;
    }
    await answerPreCheckout(token, String(query.id), true);
  } catch (error) {
    console.error("Pre-checkout validation failed:", error instanceof Error ? error.message : "unknown");
    try { await answerPreCheckout(token, String(query.id), false, "Временная ошибка проверки заказа. Попробуйте позже."); } catch {}
  }
}

export async function handleSuccessfulPayment(token: string, message: any) {
  const payment = message?.successful_payment;
  const payload = String(payment?.invoice_payload || "");
  const tid = Number(message?.from?.id);
  const amount = Number(payment?.total_amount);
  const chargeId = String(payment?.telegram_payment_charge_id || "");
  if (!payload.startsWith("bendorx_promo_") || !chargeId || payment?.currency !== "XTR") {
    console.error("Unexpected successful payment update");
    return;
  }
  const rows = await dbRequest(`promotions?invoice_payload=eq.${encodeURIComponent(payload)}&select=id,community_id,telegram_user_id,duration_days,stars_amount,status,telegram_payment_charge_id,slot_number`);
  const order: any = Array.isArray(rows) ? rows[0] : null;
  if (!order || Number(order.telegram_user_id) !== tid || Number(order.stars_amount) !== amount ||
      !Number.isInteger(Number(order.slot_number)) || Number(order.slot_number) < 1 || Number(order.slot_number) > 5) {
    console.error("Successful payment does not match a promotion order");
    return;
  }
  if (order.status === "active" && order.telegram_payment_charge_id === chargeId) return;
  if (order.status !== "pending") {
    console.error("Successful payment received for non-pending order", order.id);
    return;
  }
  const community = await dbRequest(`communities?id=eq.${Number(order.community_id)}&owner_tid=eq.${tid}&status=eq.approved&select=id`);
  if (!Array.isArray(community) || !community.length) {
    console.error("Paid promotion community is no longer approved", order.id);
    return;
  }
  const startsAt = new Date();
  const durationDays = Number(order.duration_days);
  const endsAt = durationDays > 0
    ? new Date(startsAt.getTime() + durationDays * 24 * 60 * 60 * 1000)
    : null;
  // The pending order already holds one of the five slots; activation keeps that reservation.
  const activated = await dbRequest(`promotions?id=eq.${Number(order.id)}&status=eq.pending`, "PATCH", {
    status: "active",
    telegram_payment_charge_id: chargeId,
    paid_at: startsAt.toISOString(),
    starts_at: startsAt.toISOString(),
    ends_at: endsAt ? endsAt.toISOString() : null,
  }, "return=representation");
  if (!Array.isArray(activated) || !activated.length) {
    throw new Error(`Paid promotion ${order.id} was not activated`);
  }

  const [communityRows, profileRows] = await Promise.all([
    dbRequest(`communities?id=eq.${Number(order.community_id)}&select=id,title,username,link`),
    dbRequest(`profiles?tid=eq.${tid}&select=name,username`),
  ]);
  const purchasedCommunity = Array.isArray(communityRows) ? communityRows[0] : null;
  const profile = Array.isArray(profileRows) ? profileRows[0] : null;
  const buyerName = String(profile?.name || [
    message?.from?.first_name,
    message?.from?.last_name,
  ].filter(Boolean).join(" ") || "Пользователь Telegram").trim();
  const buyerUsername = String(profile?.username || message?.from?.username || "").replace(/^@/, "");
  const channelTitle = String(purchasedCommunity?.title || "Сообщество");
  const channelUsername = String(purchasedCommunity?.username || "").replace(/^@/, "");
  const channelLink = channelUsername
    ? `https://t.me/${channelUsername}`
    : String(purchasedCommunity?.link || "");
  const moscowDate = (date: Date) => new Intl.DateTimeFormat("ru-RU", {
    timeZone: "Europe/Moscow",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date) + " МСК";

  const adminChatId = (Deno.env.get("BENDORX_ADMIN_CHAT_ID") || "").trim();
  if (adminChatId) {
    try {
      await telegram(token, "sendMessage", {
        chat_id: adminChatId,
        text: [
          "🎯 НОВАЯ ПОКУПКА РЕКЛАМЫ BENDOR-X",
          "",
          "Размещение: главный постер на главной странице",
          `Сообщество: ${channelTitle}`,
          ...(channelLink ? [`Ссылка: ${channelLink}`] : []),
          "",
          `Покупатель: ${buyerName}`,
          ...(buyerUsername ? [`Username: @${buyerUsername}`] : []),
          `Telegram ID: ${tid}`,
          "",
          `Срок размещения: ${durationDays > 0 ? durationDays + " дн." : "навсегда"}`,
          `Оплата: ${amount} ⭐ Telegram Stars`,
          `Начало: ${moscowDate(startsAt)}`,
          ...(endsAt ? [`Окончание: ${moscowDate(endsAt)}`] : []),
          "",
          "Статус: оплата подтверждена, реклама активирована.",
        ].join("\n"),
        disable_web_page_preview: true,
      });
    } catch (error) {
      console.error("Admin promotion purchase notification failed:", error instanceof Error ? error.message : "unknown");
    }
  } else {
    console.warn("BENDORX_ADMIN_CHAT_ID is not configured; promotion purchase notification was not sent");
  }

  try {
    await telegram(token, "sendMessage", {
      chat_id: message.chat.id,
      text: `⭐ Оплата получена! Сообщество «${channelTitle}» размещено на главной странице Bendor-X ${durationDays > 0 ? "на " + durationDays + " дн." : "навсегда"}${endsAt ? " Размещение завершится " + moscowDate(endsAt) + "." : ""}`,
      disable_web_page_preview: true,
    });
  } catch (error) {
    console.error("Promotion payment confirmation message failed:", error instanceof Error ? error.message : "unknown");
  }
}
