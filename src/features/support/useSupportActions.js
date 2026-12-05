import { useEffect } from 'react';

/**
 * Действия поддержки и периодическое обновление индикаторов непрочитанных ответов.
 */
export default function useSupportActions({
  api,
  notify,
  initData,
  isStaff,
  loadSupportTickets,
  loadAdmin,
  state,
}) {
  const {
    supportTickets,
    setSupportTickets,
    setSupportUnread,
    supportAdminTickets,
    setSupportAdminTickets,
    setSupportAdminUnread,
    supportSelectedTicketId,
    setSupportSelectedTicketId,
    supportReplyDraft,
    setSupportReplyDraft,
    supportSending,
    setSupportSending,
    supportSubject,
    setSupportSubject,
    supportCategory,
    supportMessage,
    setSupportMessage,
    setSupportCreateOpen,
    supportAdminSelectedId,
    setSupportAdminSelectedId,
    supportAdminReplyDraft,
    setSupportAdminReplyDraft,
    supportAdminSending,
    setSupportAdminSending,
    setSupportAdminView,
  } = state;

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

  const createSupportTicket = async (event) => {
    event.preventDefault();
    if (supportSending) return;
    setSupportSending(true);
    try {
      const created = await api('support_create', { subject: supportSubject.trim(), category: supportCategory, message: supportMessage.trim() });
      setSupportSubject('');
      setSupportMessage('');
      setSupportCreateOpen(false);
      await loadSupportTickets();
      setSupportSelectedTicketId(Number(created.id));
      notify('Обращение отправлено. Мы ответим здесь.');
    } catch (err) { notify(err.message || 'Не удалось отправить обращение.'); }
    finally { setSupportSending(false); }
  };

  const replySupportTicket = async (event) => {
    event.preventDefault();
    const message = supportReplyDraft.trim();
    if (!supportSelectedTicketId || message.length < 2 || supportSending) return;
    setSupportSending(true);
    try {
      await api('support_reply', { ticket_id: supportSelectedTicketId, message });
      setSupportReplyDraft('');
      await loadSupportTickets();
      notify('Сообщение отправлено.');
    } catch (err) { notify(err.message || 'Не удалось отправить сообщение.'); }
    finally { setSupportSending(false); }
  };

  const replyAdminSupportTicket = async (event) => {
    event.preventDefault();
    const message = supportAdminReplyDraft.trim();
    if (!supportAdminSelectedId || message.length < 2 || supportAdminSending) return;
    setSupportAdminSending(true);
    try {
      await api('support_admin_reply', { ticket_id: supportAdminSelectedId, message });
      setSupportAdminReplyDraft('');
      await loadAdmin();
      notify('Ответ отправлен пользователю.');
    } catch (err) { notify(err.message || 'Не удалось отправить ответ.'); }
    finally { setSupportAdminSending(false); }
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

  useEffect(() => {
    if (!initData) return;
    let active = true;
    let busy = false;
    const checkSupportUnread = async () => {
      if (!active || busy) return;
      busy = true;
      try {
        let tickets = await api('support_list') || [];
        if (!active) return;
        if (supportSelectedTicketId && tickets.some(ticket => Number(ticket.id) === Number(supportSelectedTicketId) && ticket.unread_for_user)) {
          await api('support_mark_read', { ticket_id: supportSelectedTicketId });
          if (!active) return;
          tickets = tickets.map(ticket => Number(ticket.id) === Number(supportSelectedTicketId) ? { ...ticket, unread_for_user: false } : ticket);
        }
        if (!active) return;
        setSupportTickets(tickets);
        setSupportUnread(tickets.some(ticket => ticket.unread_for_user));
        if (isStaff) {
          let staffTickets = await api('support_admin_list') || [];
          if (!active) return;
          if (supportAdminSelectedId && staffTickets.some(ticket => Number(ticket.id) === Number(supportAdminSelectedId) && ticket.unread_for_staff)) {
            await api('support_admin_mark_read', { ticket_id: supportAdminSelectedId });
            if (!active) return;
            staffTickets = staffTickets.map(ticket => Number(ticket.id) === Number(supportAdminSelectedId) ? { ...ticket, unread_for_staff: false } : ticket);
          }
          if (!active) return;
          setSupportAdminTickets(staffTickets);
          setSupportAdminUnread(staffTickets.some(ticket => ticket.unread_for_staff));
        }
      } catch { /* Индикаторы обновятся при следующей проверке. */ }
      finally { busy = false; }
    };
    const timer = window.setInterval(checkSupportUnread, 30000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [api, initData, isStaff, supportSelectedTicketId, supportAdminSelectedId]);

  return {
    openSupportTicket,
    openAdminSupportTicket,
    createSupportTicket,
    replySupportTicket,
    replyAdminSupportTicket,
    setAdminSupportStatus,
  };
}
