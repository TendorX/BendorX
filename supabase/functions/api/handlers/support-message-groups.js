/** Groups chronologically ordered support messages in one pass. */
export function groupSupportMessages(messages, unreadSenderRole) {
  const messagesByTicket = new Map();
  const lastMessageByTicket = new Map();

  for (const message of messages) {
    const ticketId = Number(message.ticket_id);
    const ticketMessages = messagesByTicket.get(ticketId) ?? [];
    ticketMessages.push(message);
    messagesByTicket.set(ticketId, ticketMessages);
    if (message.sender_role === unreadSenderRole) {
      lastMessageByTicket.set(ticketId, message);
    }
  }

  return { messagesByTicket, lastMessageByTicket };
}
