export function createSupportTicketActions({
  api, supportTickets, supportAdminTickets, setSupportTickets, setSupportUnread,
  setSupportSelectedTicketId, setSupportReplyDraft, setSupportAdminTickets,
  setSupportAdminUnread, setSupportAdminSelectedId, setSupportAdminReplyDraft,
  setSupportAdminView, loadAdmin, notify
}) {
  const openSupportTicket = async (ticketId) => {
    try {
      await api('support_mark_read', { ticket_id: ticketId });
      setSupportTickets(current => current.map(ticket => Number(ticket.id) === Number(ticketId) ? { ...ticket, unread_for_user: false } : ticket));
      setSupportUnread(supportTickets.some(ticket => Number(ticket.id) !== Number(ticketId) && ticket.unread_for_user));
    } catch (err) { notify(err.message || 'Не удалось открыть обращение.'); }
    setSupportSelectedTicketId(Number(ticketId));
    setSupportReplyDraft('');
  };

  const openAdminSupportTicket = async (ticketId) => {
    try {
      await api('support_admin_mark_read', { ticket_id: ticketId });
      setSupportAdminTickets(current => current.map(ticket => Number(ticket.id) === Number(ticketId) ? { ...ticket, unread_for_staff: false } : ticket));
      setSupportAdminUnread(supportAdminTickets.some(ticket => Number(ticket.id) !== Number(ticketId) && ticket.unread_for_staff));
    } catch (err) { notify(err.message || 'Не удалось открыть обращение.'); }
    setSupportAdminSelectedId(Number(ticketId));
    setSupportAdminReplyDraft('');
  };

  const setAdminSupportStatus = async (ticketId, status) => {
    try {
      await api('support_admin_status', { ticket_id: ticketId, status });
      await loadAdmin();
      setSupportAdminSelectedId(null);
      setSupportAdminReplyDraft('');
      if (status === 'in_progress') setSupportAdminView('active');
      notify(status === 'resolved' ? 'Обращение перемещено в архив.' : status === 'in_progress' ? 'Обращение возвращено в работу.' : 'Статус обращения обновлён.');
    } catch (err) { notify(err.message || 'Не удалось изменить статус.'); }
  };

  return { openSupportTicket, openAdminSupportTicket, setAdminSupportStatus };
}
