const STAFF_REPLY_WAITING_STATUSES = new Set(["waiting_user", "resolved", "closed"]);

/**
 * A user reply is activity in the same ticket, never a new ticket.
 * Notify moderators only when the user responds after staff or reopens a finished ticket.
 */
export function getSupportUserReplyTransition(status) {
  const currentStatus = String(status || "open").toLowerCase();
  const shouldNotifyStaff = STAFF_REPLY_WAITING_STATUSES.has(currentStatus);

  return {
    nextStatus: shouldNotifyStaff ? "open" : currentStatus,
    shouldNotifyStaff,
  };
}
