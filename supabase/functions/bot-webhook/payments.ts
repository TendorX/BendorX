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
    const communities = await dbRequest(`communities?id=eq.${Number(order.community_id)}&owner_tid=eq.${tid}&status=eq.approved&deleted_at=is.null&select=id`);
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

async function findRefundInStarHistory(token: string, chargeId: string, userId: number) {
  const pageSize = 100;
  const maxPages = 100;
  let offset = 0;
  for (let page = 0; page < maxPages; page++) {
    const result = await telegram(token, "getStarTransactions", { offset, limit: pageSize });
    if (!Array.isArray(result?.transactions)) {
      throw new Error("Telegram returned an invalid StarTransactions response");
    }
    const transactions = result.transactions;
    const refunded = transactions.some((transaction: any) =>
      String(transaction?.id || "") === chargeId &&
      transaction?.receiver?.type === "user" &&
      String(transaction?.receiver?.user?.id || "") === String(userId)
    );
    if (refunded) return "refunded" as const;
    if (transactions.length < pageSize) return "not_found" as const;
    offset += transactions.length;
  }
  return "incomplete" as const;
}

export async function processPromotionRefunds(token: string) {
  const claims = await dbRequest("rpc/tx_promotion_refund_claim", "POST", {
    p_limit: 1,
    p_lease_seconds: 180,
  });
  if (!Array.isArray(claims)) throw new Error("Promotion refund queue returned an invalid batch");

  for (const claim of claims) {
    let result: "refunded" | "refund_unknown" = "refund_unknown";
    let detail = "";
    try {
      if (claim.reconcile_only === true) {
        const history = await findRefundInStarHistory(token, String(claim.telegram_payment_charge_id || ""), Number(claim.telegram_user_id));
        result = history === "refunded" ? "refunded" : "refund_unknown";
        if (result === "refund_unknown") detail = history === "incomplete"
          ? "Refund history scan reached the safety limit; manual reconciliation required"
          : "Expired refund lease; no matching refund found in complete Telegram history";
      } else {
        try {
          const refunded = await telegram(token, "refundStarPayment", {
            user_id: Number(claim.telegram_user_id),
            telegram_payment_charge_id: String(claim.telegram_payment_charge_id || ""),
          });
          if (refunded === true) result = "refunded";
          else detail = "Telegram did not confirm the refund; checking transaction history";
        } catch (error) {
          detail = error instanceof Error ? error.message : "refundStarPayment returned an uncertain error";
        }
        if (result !== "refunded") {
          const history = await findRefundInStarHistory(token, String(claim.telegram_payment_charge_id || ""), Number(claim.telegram_user_id));
          result = history === "refunded" ? "refunded" : "refund_unknown";
          if (result === "refund_unknown") {
            detail = [detail, history === "incomplete"
              ? "History scan reached the safety limit"
              : "No matching outgoing refund transaction found"].filter(Boolean).join("; ");
          }
        }
      }
    } catch (error) {
      detail = [detail, error instanceof Error ? error.message : "refund reconciliation failed"].filter(Boolean).join("; ");
      result = "refund_unknown";
    }

    const saved = await dbRequest("rpc/tx_promotion_refund_finish", "POST", {
      p_id: claim.id,
      p_lease_token: claim.lease_token,
      p_result: result,
      p_error: detail || null,
    });
    if (saved !== true) {
      console.error("Promotion refund result was not saved because its lease was lost", { paymentId: claim.id });
    } else if (result === "refund_unknown") {
      console.error("Telegram Stars refund requires manual reconciliation", { paymentId: claim.id, detail });
    }
  }
}

export async function drainPromotionOutbox(token: string) {
  const events = await dbRequest("rpc/tx_promotion_outbox_claim", "POST", { p_limit: 20, p_lease_seconds: 120 });
  if (!Array.isArray(events)) throw new Error("Promotion notification outbox returned an invalid batch");
  const moscowDate = (value: unknown) => {
    const date = new Date(String(value || ""));
    if (!Number.isFinite(date.getTime())) return "не указано";
    return new Intl.DateTimeFormat("ru-RU", { timeZone: "Europe/Moscow", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(date) + " МСК";
  };
  for (const event of events) {
    const data = event?.payload || {};
    let messageText = "";
    if (event?.event_type === "buyer_promotion_activated") {
      const title = String(data.community_title || "Сообщество");
      const days = Number(data.duration_days) || 0;
      messageText = `⭐ Оплата получена! Сообщество «${title}» размещено на главной странице Bendor-X на ${days} дн.${data.ends_at ? " Размещение завершится " + moscowDate(data.ends_at) + "." : ""}`;
    } else if (event?.event_type === "buyer_promotion_refunded") {
      const title = String(data.community_title || "Сообщество");
      const amount = Number(data.amount) || 0;
      messageText = `↩️ Возврат подтверждён: ${amount} ⭐ за продвижение сообщества «${title}».`;
    } else if (event?.event_type === "admin_promotion_activated") {
      const title = String(data.community_title || "Сообщество");
      const link = String(data.community_link || "");
      const days = Number(data.duration_days) || 0;
      const username = String(data.buyer_username || "").replace(/^@/, "");
      messageText = [
        "🎯 НОВАЯ ПОКУПКА РЕКЛАМЫ BENDOR-X", "",
        "Размещение: главный постер на главной странице",
        `Сообщество: ${title}`, ...(link ? [`Ссылка: ${link}`] : []), "",
        `Покупатель: ${String(data.buyer_name || "Пользователь Telegram")}`,
        ...(username ? [`Username: @${username}`] : []),
        `Telegram ID: ${data.telegram_user_id || ""}`, "",
        `Срок размещения: ${days} дн.`,
        `Оплата: ${Number(data.amount) || 0} ⭐ Telegram Stars`,
        `Начало: ${moscowDate(data.starts_at)}`,
        ...(data.ends_at ? [`Окончание: ${moscowDate(data.ends_at)}`] : []), "",
        "Статус: оплата подтверждена, реклама активирована.",
      ].join("\n");
    } else {
      await dbRequest("rpc/tx_promotion_outbox_failed", "POST", { p_id: event.id, p_lease_token: event.lease_token, p_error: "Unknown event type" });
      continue;
    }
    try {
      await telegram(token, "sendMessage", { chat_id: event.recipient_chat_id, text: messageText, disable_web_page_preview: true });
      const marked = await dbRequest("rpc/tx_promotion_outbox_sent", "POST", { p_id: event.id, p_lease_token: event.lease_token });
      if (marked !== true) throw new Error("Outbox lease was lost before marking notification sent");
    } catch (error) {
      const detail = error instanceof Error ? error.message : "unknown delivery error";
      await dbRequest("rpc/tx_promotion_outbox_failed", "POST", { p_id: event.id, p_lease_token: event.lease_token, p_error: detail });
      console.error("Promotion notification delivery failed:", detail);
    }
  }
}

export async function handleSuccessfulPayment(token: string, message: any) {
  const payment = message?.successful_payment;
  const payload = String(payment?.invoice_payload || "");
  const tid = Number(message?.from?.id);
  const amount = Number(payment?.total_amount);
  const chargeId = String(payment?.telegram_payment_charge_id || "");
  const currency = String(payment?.currency || "");

  if (!payload || !Number.isSafeInteger(tid) || tid <= 0 || !chargeId || currency !== "XTR") {
    console.error("Unexpected successful payment update", {
      hasPayload: Boolean(payload), validTelegramUser: Number.isSafeInteger(tid) && tid > 0,
      hasChargeId: Boolean(chargeId), currency,
    });
    return;
  }

  const profileRows = await dbRequest(`profiles?tid=eq.${tid}&select=name,username`);
  const profile = Array.isArray(profileRows) ? profileRows[0] : null;
  const buyerName = String(profile?.name || [message?.from?.first_name, message?.from?.last_name].filter(Boolean).join(" ") || "Пользователь Telegram").trim();
  const buyerUsername = String(profile?.username || message?.from?.username || "").replace(/^@/, "");
  const adminChatId = (Deno.env.get("BENDORX_ADMIN_CHAT_ID") || "").trim();
  const buyerChatId = String(message?.chat?.id || tid);

  const settlement = await dbRequest("rpc/tx_promotion_payment_success", "POST", {
    p_invoice_payload: payload, p_tid: tid, p_amount: amount, p_currency: currency,
    p_charge_id: chargeId, p_buyer_chat_id: buyerChatId,
    p_admin_chat_id: adminChatId || null, p_buyer_name: buyerName,
    p_buyer_username: buyerUsername,
  });
  const state = String(settlement?.state || "");
  if (state === "refund_pending" || state === "refund_in_progress") {
    // A duplicate webhook may arrive while a refund lease is active or after
    // it expires. The claim RPC safely ignores active leases and only allows
    // expired leases into history-reconciliation mode.
    await processPromotionRefunds(token);
    await drainPromotionOutbox(token);
    if (state === "refund_pending") {
      console.error("Telegram Stars payment requires refund review", {
        chargeId, reason: settlement?.reason || "activation_not_possible",
      });
    }
    return;
  }
  await drainPromotionOutbox(token);
  if (state === "review_required") {
    console.error("Telegram Stars payment requires manual review", {
      chargeId, reason: settlement?.reason || "payment_mismatch",
    });
    return;
  }
  if (state !== "activated") {
    console.error("Unexpected Telegram Stars settlement state", { chargeId, state });
    return;
  }
  if (settlement?.duplicate) return;
}
