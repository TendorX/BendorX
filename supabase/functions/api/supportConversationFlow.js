export const SUPPORT_NOTIFICATION_QUIET_PERIOD_MS = 5 * 60 * 1000;

/**
 * Notify the other side only when the previous message is at least five
 * minutes old. The current message is inserted after this check.
 */
export function shouldNotifySupportCounterpart(lastMessageAt, now = Date.now()) {
  if (!lastMessageAt) return true;
  const lastMessageTime = Date.parse(lastMessageAt);
  if (!Number.isFinite(lastMessageTime)) return true;
  return now - lastMessageTime >= SUPPORT_NOTIFICATION_QUIET_PERIOD_MS;
}
