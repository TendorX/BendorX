import { useCallback, useEffect } from 'react';

/** Действия поддержки и периодическое обновление индикаторов непрочитанных ответов. */
export default function useSupportActions({ api, notify, initData, isStaff, loadAdmin, state }) {
  const {
    supportTickets, supportAdminTickets,
    setSupportTickets, setSupportUnread,
    setSupportAdminTickets, setSupportAdminUnread,
    setSupportLoading, setSupportCreateOpen,
    supportSubject, setSupportSubject,
    supportCategory, supportMessage, setSupportMessage,
    supportReplyDraft, setSupportReplyDraft,
    supportSelectedTicketId, setSupportSelectedTicketId,
    supportSending, setSupportSending,
    supportAdminSelectedId, setSupportAdminSelectedId,
    supportAdminReplyDraft, setSupportAdminReplyDraft,
    supportAdminSending, setSupportAdminSending,
    setSupportAdminView,
  } = state;

  const loadSupportTickets = useCallback(async () => {
    if (!initData) return;
    setSupportLoading(true);
    try {
      const tickets = await api('support_list') || [];
      setSupportTickets(tickets);
      setSupportUnread(tickets.some(ticket => ticket.unread_for_user));
    } finally {
      setSupportLoading(false);
    }
  }, [api, initData, setSupportLoading, setSupportTickets, setSupportUnread]);

  const openSupportTicket = async (ticketId) => {
    try {
      await api('support_mark_read', { ticket_id: ticketId });
      setSupportTickets(current => current.map(ticket =>
        Number(ticket.id) === Number(ticketId) ? { ...ticket, unread_for_user: false } : ticket
      ));
      setSupportUnread(supportTickets.some(ticket =>
        Number(ticket.id) !== Number(ticketId) && ticket.unread_for_user
      ));
    } catch (err) {
      notify(err.message || 'Не удалось открыть обращение.');
    }
    setSupportSelectedTicketId(Number(ticketId));
    setSupportReplyDraft('');
  };

  const openAdminSupportTicket = async (ticketId) => {
    try {
      await api('support_admin_mark_read', { ticket_id: ticketId });
      setSupportAdminTickets(current => current.map(ticket =>
        Number(ticket.id) === Number(ticketId) ? { ...ticket, unread_for_staff: false } : ticket
      ));
      setSupportAdminUnread(supportAdminTickets.some(ticket =>
        Number(ticket.id) !== Number(ticketId) && ticket.unread_for_staff
      ));
    } catch (err) {
      notify(err.message || 'Не удалось открыть обращение.');
    }
    setSupportAdminSelectedId(Number(ticketId));
    setSupportAdminReplyDraft('');
  };

  const setAdminSupportStatus = async (ticketId, status) => {
    try {
      await api('support_admin_status', { ticket_id: ticketId, status });

      if (status === 'resolved' || status === 'closed') {
        setSupportAdminSelectedId(null);
        setSupportAdminReplyDraft('');
      } else if (status === 'in_progress') {
        // Сразу сохраняем открытое обращение: обновление всей панели не должно закрыть диалог.
        setSupportAdminSelectedId(Number(ticketId));
        setSupportAdminView('active');
      }

      // Обновляем только очередь поддержки, не перезагружая остальные разделы админ-панели.
      setSupportAdminTickets(current => current.map(ticket =>
        Number(ticket.id) === Number(ticketId) ? { ...ticket, status } : ticket
      ));
      try {
        const refreshedTickets = await api('support_admin_list') || [];
        setSupportAdminTickets(refreshedTickets);
        setSupportAdminUnread(refreshedTickets.some(ticket => ticket.unread_for_staff));
      } catch {
        // Локальное состояние уже обновлено; список можно обновить вручную.
      }

      notify(status === 'resolved' || status === 'closed'
        ? 'Обращение перемещено в архив.'
        : status === 'in_progress'
          ? 'Обращение взято в работу.'
          : 'Статус обращения обновлён.');
    } catch (err) {
      notify(err.message || 'Не удалось изменить статус.');
    }
  };

  const createSupportTicket = async (event) => {
    event.preventDefault();
    if (supportSending) return;
    setSupportSending(true);
    try {
      const created = await api('support_create', {
        subject: supportSubject.trim(),
        category: supportCategory,
        message: supportMessage.trim(),
      });
      setSupportSubject('');
      setSupportMessage('');
      setSupportCreateOpen(false);
      await loadSupportTickets();
      setSupportSelectedTicketId(Number(created.id));
      notify('Обращение отправлено. Мы ответим здесь.');
    } catch (err) {
      notify(err.message || 'Не удалось отправить обращение.');
    } finally {
      setSupportSending(false);
    }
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
    } catch (err) {
      notify(err.message || 'Не удалось отправить сообщение.');
    } finally {
      setSupportSending(false);
    }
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
    } catch (err) {
      notify(err.message || 'Не удалось отправить ответ.');
    } finally {
      setSupportAdminSending(false);
    }
  };

  useEffect(() => {
    if (!initData) return;
    const checkSupportUnread = async () => {
      try {
        let tickets = await api('support_list') || [];
        if (supportSelectedTicketId && tickets.some(ticket =>
          Number(ticket.id) === Number(supportSelectedTicketId) && ticket.unread_for_user
        )) {
          await api('support_mark_read', { ticket_id: supportSelectedTicketId });
          tickets = tickets.map(ticket =>
            Number(ticket.id) === Number(supportSelectedTicketId)
              ? { ...ticket, unread_for_user: false }
              : ticket
          );
        }
        setSupportTickets(tickets);
        setSupportUnread(tickets.some(ticket => ticket.unread_for_user));
        if (isStaff) {
          let staffTickets = await api('support_admin_list') || [];
          if (supportAdminSelectedId && staffTickets.some(ticket =>
            Number(ticket.id) === Number(supportAdminSelectedId) && ticket.unread_for_staff
          )) {
            await api('support_admin_mark_read', { ticket_id: supportAdminSelectedId });
            staffTickets = staffTickets.map(ticket =>
              Number(ticket.id) === Number(supportAdminSelectedId)
                ? { ...ticket, unread_for_staff: false }
                : ticket
            );
          }
          setSupportAdminTickets(staffTickets);
          setSupportAdminUnread(staffTickets.some(ticket => ticket.unread_for_staff));
        }
      } catch {
        // Индикаторы обновятся при следующей проверке.
      }
    };
    // В открытой переписке проверяем входящие сообщения чаще, чтобы unread и чат обновлялись почти сразу.
    const pollInterval = supportSelectedTicketId || supportAdminSelectedId ? 5000 : 30000;
    checkSupportUnread();
    const timer = window.setInterval(checkSupportUnread, pollInterval);
    return () => window.clearInterval(timer);
  }, [
    api, initData, isStaff, supportSelectedTicketId, supportAdminSelectedId,
    setSupportTickets, setSupportUnread, setSupportAdminTickets, setSupportAdminUnread,
  ]);

  return {
    loadSupportTickets,
    openSupportTicket,
    openAdminSupportTicket,
    setAdminSupportStatus,
    createSupportTicket,
    replySupportTicket,
    replyAdminSupportTicket,
  };
}
