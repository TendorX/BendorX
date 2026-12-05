import { ApiError } from "../../_shared/http.ts";
import { cleanText } from "../../_shared/validation.ts";

type SuggestionContext = {
  db: any;
  tid: number;
  body: any;
  user: any;
  displayName: string;
  rpc: (name: string, params: Record<string, unknown>) => Promise<any>;
  sendAdminReport: (eventName: string, message: string) => Promise<void>;
};

/** Сохраняет предложение пользователя и отправляет уведомление администраторам. */
export async function handleImprovementSuggestionAction(
  action: string,
  { db, tid, body, user, displayName, rpc, sendAdminReport }: SuggestionContext,
): Promise<{ handled: boolean; data?: any }> {
  switch (action) {
    case "suggestion_create":
      break;
    default:
      return { handled: false };
  }
  const message = String(body.message ?? "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, " ")
    .trim();
  if (!message) throw new ApiError(400, "Напиши, что ты хотел бы улучшить или добавить.");
  if (message.length > 4000) throw new ApiError(400, "Предложение не должно превышать 4000 символов.");

  await rpc("tx_rate_limit_consume", {
    p_action: "suggestion_create",
    p_actor: tid,
    p_limit: 5,
    p_window_seconds: 3600,
  });

  const username = cleanText(user.username, 32).replace(/^@/, "");
  const { data: suggestion, error } = await db.from("improvement_suggestions")
    .insert({ user_tid: tid, username: username || null, display_name: cleanText(displayName, 120) || null, message })
    .select("id,created_at")
    .single();
  if (error || !suggestion) {
    console.error("Improvement suggestion save failed", error?.code);
    throw new ApiError(500, "Не удалось сохранить предложение. Попробуй ещё раз.");
  }

  const userLabel = cleanText(displayName, 120) || "Пользователь Telegram";
  const profileLink = username ? `https://t.me/${username}` : `tg://user?id=${tid}`;
  const sentAt = new Date(suggestion.created_at).toLocaleString("ru-RU", { timeZone: "Europe/Moscow" }) + " МСК";
  await sendAdminReport("improvement_suggestion", [
    "💡 НОВОЕ ПРЕДЛОЖЕНИЕ ПО УЛУЧШЕНИЮ BENDOR-X",
    "",
    `Обращение №${suggestion.id}`,
    `Пользователь: ${userLabel}`,
    `Username: ${username ? "@" + username : "не указан"}`,
    `Профиль: ${profileLink}`,
    `Telegram ID: ${tid}`,
    "",
    "ТЕКСТ ПРЕДЛОЖЕНИЯ:",
    message,
    "",
    `Время отправки: ${sentAt}`,
  ].join("\n"));

  return { handled: true, data: { id: suggestion.id, created_at: suggestion.created_at } };
}
