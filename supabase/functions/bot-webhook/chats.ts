import { dbRequest } from "../_shared/supabase-rest.ts";

export async function handleMyChatMember(update: any) {
  const chat = update?.chat;
  const newStatus = String(update?.new_chat_member?.status || "");
  const actorTid = Number(update?.from?.id);
  const chatId = Number(chat?.id);
  const chatType = String(chat?.type || "");
  if (!Number.isSafeInteger(chatId) || !["group", "supergroup", "channel"].includes(chatType)) return;

  const row = {
    chat_id: chatId,
    title: String(chat?.title || "").slice(0, 120),
    username: chat?.username ? String(chat.username).replace(/^@/, "").slice(0, 32) : null,
    chat_type: chatType,
    bot_status: newStatus,
    added_by_tid: Number.isSafeInteger(actorTid) && actorTid > 0 ? actorTid : null,
    updated_at: new Date().toISOString(),
  };
  await dbRequest("bot_connected_chats?on_conflict=chat_id", "POST", row, "resolution=merge-duplicates,return=minimal");
}
