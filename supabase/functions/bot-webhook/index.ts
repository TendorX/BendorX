import { APP_URL, getBotToken, webhookSecret, escapeHtml, jsonResponse, telegram } from "../_shared/telegram-bot.ts";
import { handleMyChatMember } from "./chats.ts";
import { handlePreCheckout, handleSuccessfulPayment } from "./payments.ts";
Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response("ok", { status: 200 });
  try {
    const token = await getBotToken();
    const expectedSecret = await webhookSecret(token);
    const receivedSecret = req.headers.get("x-telegram-bot-api-secret-token") || "";
    if (receivedSecret !== expectedSecret) return new Response("Unauthorized", { status: 401 });
    const update = await req.json();
    if (update?.my_chat_member) {
      await handleMyChatMember(update.my_chat_member);
      return new Response("ok", { status: 200 });
    }
    if (update?.pre_checkout_query) {
      await handlePreCheckout(token, update.pre_checkout_query);
      return new Response("ok", { status: 200 });
    }
    const message = update?.message;
    if (message?.successful_payment) {
      await handleSuccessfulPayment(token, message);
      return new Response("ok", { status: 200 });
    }
    const text = String(message?.text || "").trim();
    const chatId = message?.chat?.id;
    if (message?.chat?.type !== "private" || !chatId || !/^\/start(?:@[A-Za-z0-9_]+)?(?:\s|$)/i.test(text)) {
      return new Response("ok", { status: 200 });
    }
    const firstName = escapeHtml(message?.from?.first_name || "друг");
    const welcome = [
      `Привет, ${firstName}! 👋`, "", "<b>Добро пожаловать в Bendor-X!</b>", "",
      "Здесь ты можешь находить интересные Telegram-каналы и сообщества, продвигать собственный проект, получать голоса и следить за статистикой публикаций.", "",
      "Нажми кнопку ниже, чтобы открыть каталог и начать пользоваться приложением. 🚀",
    ].join("\n");
    await telegram(token, "sendMessage", {
      chat_id: chatId, text: welcome, parse_mode: "HTML", disable_web_page_preview: true,
      reply_markup: { inline_keyboard: [[{ text: "🚀 Открыть приложение", web_app: { url: APP_URL } }]] },
    });
    return new Response("ok", { status: 200 });
  } catch (error) {
    console.error("Bendor-X webhook failed:", error instanceof Error ? error.message : "unknown");
    return jsonResponse({ error: "Internal error" }, 500);
  }
});
