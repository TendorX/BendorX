import { useEffect, useRef } from 'react';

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
  const createTicketInFlightRef = useRef(false);
  const userReplyRequestsRef = useRef(new Set());
  const adminReplyRequestsRef = useRef(new Set());
  const adminStatusRequestsRef = useRef(new Set());
  const openUserTicketRequestIdRef = useRef(0);
  const openAdminTicketRequestIdRef = useRef(0);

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

  // Read the state values only after destructuring them from the input.
  const supportTicketsRef = useRef(supportTickets);
  const supportAdminTicketsRef = useRef(supportAdminTickets);

  useEffect(() => { supportTicketsRef.current = supportTickets; }, [supportTickets]);
  useEffect(() => { supportAdminTicketsRef.current = supportAdminTickets; }, [supportAdminTickets]);

  const openSupportTicket = async (ticketId) => {
    const requestId = ++openUserTicketRequestIdRef.current;
    try {
      await api('support_mark_read', { ticket_id: ticketId });
    } catch (err) {
      if (requestId === openUserTicketRequestIdRef.current) notify(err.message || 'Не удалось отметить сообщения прочитанными.');
    }
    if (requestId !== openUserTicketRequestIdRef.current) return;
    try {
      const tickets = await api('support_list', { ticket_id: ticketId }) || [];
      if (requestId !== openUserTicketRequestIdRef.current) return;
      const detail = tickets[0];
      if (!detail) throw new Error('Обращение не найдено.');
      // Detail fetched after mark-read is authoritative: a reply arriving
      // between the mutation and this read must remain visibly unread.
      const updatedTicket = detail;
      setSupportTickets(current => current.some(ticket => Number(ticket.id) === Number(ticketId))
        ? current.map(ticket => Number(ticket.id) === Number(ticketId) ? updatedTicket : ticket)
        : [updatedTicket, ...current]);
      setSupportUnread(supportTicketsRef.current.some(ticket => Number(ticket.id) !== Number(ticketId) && ticket.unread_for_user) || Boolean(updatedTicket.unread_for_user));
      setSupportSelectedTicketId(Number(ticketId));
      setSupportReplyDraft('');
    } catch (err) {
      if (requestId === openUserTicketRequestIdRef.current) notify(err.message || 'Не удалось открыть обращение.');
    }
  };

  const openAdminSupportTicket = async (ticketId) => {
    const requestId = ++openAdminTicketRequestIdRef.current;
    try {
      await api('support_admin_mark_read', { ticket_id: ticketId });
    } catch (err) {
      if (requestId === openAdminTicketRequestIdRef.current) notify(err.message || 'Не удалось отметить сообщения прочитанными.');
    }
    if (requestId !== openAdminTicketRequestIdRef.current) return;
    try {
      const tickets = await api('support_admin_list', { ticket_id: ticketId }) || [];
      if (requestId !== openAdminTicketRequestIdRef.current) return;
      const detail = tickets[0];
      if (!detail) throw new Error('Обращение не найдено.');
      // Detail fetched after mark-read is authoritative: a new user reply
      // arriving during the request must not have its unread flag erased.
      const updatedTicket = detail;
      setSupportAdminTickets(current => current.some(ticket => Number(ticket.id) === Number(ticketId))
        ? current.map(ticket => Number(ticket.id) === Number(ticketId) ? updatedTicket : ticket)
        : [updatedTicket, ...current]);
      setSupportAdminUnread(supportAdminTicketsRef.current.some(ticket => Number(ticket.id) !== Number(ticketId) && ticket.unread_for_staff) || Boolean(updatedTicket.unread_for_staff));
      setSupportAdminSelectedId(Number(ticketId));
      setSupportAdminReplyDraft('');
    } catch (err) {
      if (requestId === openAdminTicketRequestIdRef.current) notify(err.message || 'Не удалось открыть обращение.');
    }
  };

  const createSupportTicket = async (event) => {
    event.preventDefault();
    if (supportSending || createTicketInFlightRef.current) return;
    createTicketInFlightRef.current = true;
    setSupportSending(true);
    try {
      const created = await api('support_create', { subject: supportSubject.trim(), category: supportCategory, message: supportMessage.trim() });
      setSupportSubject('');
      setSupportMessage('');
      setSupportCreateOpen(false);
      await loadSupportTickets();
      await openSupportTicket(created.id);
      notify('Обращение отправлено. Мы ответим здесь.');
    } catch (err) { notify(err.message || 'Не удалось отправить обращение.'); }
    finally { createTicketInFlightRef.current = false; setSupportSending(false); }
  };

  const replySupportTicket = async (event) => {
    event.preventDefault();
    const message = supportReplyDraft.trim();
    const ticketId = Number(supportSelectedTicketId);
    if (!ticketId || message.length < 2 || supportSending || userReplyRequestsRef.current.has(ticketId)) return;
    userReplyRequestsRef.current.add(ticketId);
    setSupportSending(true);
    try {
      await api('support_reply', { ticket_id: supportSelectedTicketId, message });
      setSupportReplyDraft('');
      await loadSupportTickets();
      const refreshed = await api('support_list', { ticket_id: supportSelectedTicketId }) || [];
      if (refreshed[0]) {
        setSupportTickets(current => current.map(ticket =>
          Number(ticket.id) === Number(supportSelectedTicketId) ? refreshed[0] : ticket
        ));
      }
      notify('Сообщение отправлено.');
    } catch (err) { notify(err.message || 'Не удалось отправить сообщение.'); }
    finally { userReplyRequestsRef.current.delete(ticketId); setSupportSending(false); }
  };

  const replyAdminSupportTicket = async (event) => {
    event.preventDefault();
    const message = supportAdminReplyDraft.trim();
    const ticketId = Number(supportAdminSelectedId);
    if (!ticketId || message.length < 2 || supportAdminSending || adminReplyRequestsRef.current.has(ticketId)) return;
    adminReplyRequestsRef.current.add(ticketId);
    setSupportAdminSending(true);
    try {
      await api('support_admin_reply', { ticket_id: supportAdminSelectedId, message });
      setSupportAdminReplyDraft('');
      await loadAdmin();
      const refreshed = await api('support_admin_list', { ticket_id: supportAdminSelectedId }) || [];
      if (refreshed[0]) {
        setSupportAdminTickets(current => current.map(ticket =>
          Number(ticket.id) === Number(supportAdminSelectedId) ? refreshed[0] : ticket
        ));
      }
      notify('Ответ отправлен пользователю.');
    } catch (err) { notify(err.message || 'Не удалось отправить ответ.'); }
    finally { adminReplyRequestsRef.current.delete(ticketId); setSupportAdminSending(false); }
  };

  const setAdminSupportStatus = async (ticketId, status) => {
    const requestKey = Number(ticketId);
    if (!requestKey || adminStatusRequestsRef.current.has(requestKey)) return;
    adminStatusRequestsRef.current.add(requestKey);
    try {
      await api('support_admin_status', { ticket_id: ticketId, status });
      await loadAdmin();
      setSupportAdminSelectedId(null);
      setSupportAdminReplyDraft('');
      if (status === 'in_progress') setSupportAdminView('active');
      notify(status === 'resolved' ? 'Обращение перемещено в архив.' : status === 'in_progress' ? 'Обращение возвращено в работу.' : 'Статус обращения обновлён.');
    } catch (err) { notify(err.message || 'Не удалось изменить статус.'); }
    finally { adminStatusRequestsRef.current.delete(requestKey); }
  };

  useEffect(() => {
    if (!initData) return;
    let active = true;
    let busy = false;
    const checkSupportUnread = async () => {
      if (!active || busy || document.visibilityState !== 'visible') return;
      busy = true;
      try {
        if (supportSelectedTicketId) {
          const tickets = await api('support_list', { ticket_id: supportSelectedTicketId }) || [];
          if (!active) return;
          let updatedTicket = tickets[0] || null;
          if (updatedTicket?.unread_for_user) {
            await api('support_mark_read', { ticket_id: supportSelectedTicketId });
            if (!active) return;
            updatedTicket = { ...updatedTicket, unread_for_user: false };
          }
          if (!active) return;
          const otherUnread = supportTicketsRef.current.some(ticket =>
            Number(ticket.id) !== Number(supportSelectedTicketId) && ticket.unread_for_user
          );
          setSupportTickets(current => current.map(ticket =>
            Number(ticket.id) === Number(supportSelectedTicketId) && updatedTicket ? updatedTicket : ticket
          ));
          setSupportUnread(Boolean(otherUnread || updatedTicket?.unread_for_user));
        } else {
          const unreadRows = await api('support_unread') || [];
          if (!active) return;
          const unreadIds = new Set(unreadRows.filter(row => row.unread).map(row => Number(row.ticket_id)));
          setSupportTickets(current => current.map(ticket => ({
            ...ticket, unread_for_user: unreadIds.has(Number(ticket.id)),
          })));
          setSupportUnread(unreadRows.some(row => row.unread));
        }
        if (isStaff) {
          if (supportAdminSelectedId) {
            const staffTickets = await api('support_admin_list', { ticket_id: supportAdminSelectedId }) || [];
            if (!active) return;
            let updatedTicket = staffTickets[0] || null;
            if (updatedTicket?.unread_for_staff) {
              await api('support_admin_mark_read', { ticket_id: supportAdminSelectedId });
              if (!active) return;
              updatedTicket = { ...updatedTicket, unread_for_staff: false };
            }
            if (!active) return;
            const otherUnread = supportAdminTicketsRef.current.some(ticket =>
              Number(ticket.id) !== Number(supportAdminSelectedId) && ticket.unread_for_staff
            );
            setSupportAdminTickets(current => current.map(ticket =>
              Number(ticket.id) === Number(supportAdminSelectedId) && updatedTicket ? updatedTicket : ticket
            ));
            setSupportAdminUnread(Boolean(otherUnread || updatedTicket?.unread_for_staff));
          } else {
            const unreadRows = await api('support_admin_unread') || [];
            if (!active) return;
            const unreadIds = new Set(unreadRows.filter(row => row.unread).map(row => Number(row.ticket_id)));
            setSupportAdminTickets(current => current.map(ticket => ({
              ...ticket, unread_for_staff: unreadIds.has(Number(ticket.id)),
            })));
            setSupportAdminUnread(unreadRows.some(row => row.unread));
          }
        }
      } catch { /* Индикаторы обновятся при следующей проверке. */ }
      finally { busy = false; }
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') checkSupportUnread();
    };
    const timer = window.setInterval(checkSupportUnread, 30000);
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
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
