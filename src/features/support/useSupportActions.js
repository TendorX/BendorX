import { useCallback, useEffect, useRef } from 'react';

function mergeTicketRows(current, incoming, append) {
  const previous = new Map((current || []).map(ticket => [Number(ticket.id), ticket]));
  const rows = (incoming || []).map(ticket => {
    const old = previous.get(Number(ticket.id));
    return old ? { ...ticket, messages: old.messages || [], messages_has_more: old.messages_has_more || false, messages_next_before: old.messages_next_before || null } : ticket;
  });
  if (!append) {
    const incomingIds = new Set(rows.map(ticket => Number(ticket.id)));
    const previouslyLoadedPages = (current || []).filter(ticket => !incomingIds.has(Number(ticket.id)));
    return [...rows, ...previouslyLoadedPages];
  }
  const merged = [...(current || [])];
  for (const row of rows) {
    const index = merged.findIndex(ticket => Number(ticket.id) === Number(row.id));
    if (index >= 0) merged[index] = { ...merged[index], ...row };
    else merged.push(row);
  }
  return merged;
}

function updateConversation(setTickets, ticketId, conversation, prepend = false) {
  setTickets(current => current.map(ticket => {
    if (Number(ticket.id) !== Number(ticketId)) return ticket;
    const oldMessages = ticket.messages || [];
    const incoming = conversation.messages || [];
    const incomingIds = new Set(incoming.map(message => Number(message.id)));
    const oldestIncomingId = incoming.length ? Number(incoming[0].id) : Infinity;
    const olderLoaded = oldMessages.filter(message => !incomingIds.has(Number(message.id)) && Number(message.id) < oldestIncomingId);
    const messages = prepend
      ? [...incoming, ...oldMessages.filter(old => !incomingIds.has(Number(old.id)))]
      : [...olderLoaded, ...incoming];
    const retainedOlderPage = !prepend && olderLoaded.length > 0;
    return {
      ...ticket,
      messages,
      messages_has_more: prepend ? Boolean(conversation.has_more) : Boolean(conversation.has_more || (retainedOlderPage && ticket.messages_has_more)),
      messages_next_before: prepend ? conversation.next_before : (retainedOlderPage ? ticket.messages_next_before : conversation.next_before),
    };
  }));
}

export default function useSupportActions({ api, notify, initData, isStaff, state }) {
  const {
    supportTickets, supportAdminTickets, supportSelectedTicketId, supportAdminSelectedId,
    setSupportTickets, setSupportUnread, setSupportHasMore,
    setSupportAdminTickets, setSupportAdminUnread, setSupportAdminHasMore,
    setSupportLoading, setSupportCreateOpen, supportSubject, setSupportSubject,
    supportCategory, supportMessage, setSupportMessage, supportReplyDraft, setSupportReplyDraft,
    setSupportSending, setSupportAdminReplyDraft, supportAdminSending, setSupportAdminSending,
    setSupportAdminSelectedId, setSupportSelectedTicketId, setSupportAdminView,
  } = state;

  const pollInFlight = useRef(false);
  const userOffset = useRef(0);
  const staffOffset = useRef(0);

  const loadSupportTickets = useCallback(async ({ append = false, quiet = false } = {}) => {
    if (!initData) return;
    if (!quiet) setSupportLoading(true);
    try {
      const offset = append ? userOffset.current : 0;
      const result = await api('support_list', { offset });
      const rows = result?.tickets || [];
      setSupportTickets(current => mergeTicketRows(current, rows, append));
      setSupportUnread(current => append ? current || rows.some(ticket => ticket.unread_for_user) : rows.some(ticket => ticket.unread_for_user));
      setSupportHasMore(Boolean(result?.has_more));
      userOffset.current = append ? offset + rows.length : Math.max(userOffset.current, rows.length);
    } finally {
      if (!quiet) setSupportLoading(false);
    }
  }, [api, initData, setSupportLoading, setSupportTickets, setSupportUnread, setSupportHasMore]);

  const loadAdminSupportTickets = useCallback(async ({ append = false, quiet = false } = {}) => {
    if (!initData || !isStaff) return;
    const offset = append ? staffOffset.current : 0;
    const result = await api('support_admin_list', { offset });
    const rows = result?.tickets || [];
    setSupportAdminTickets(current => mergeTicketRows(current, rows, append));
    setSupportAdminUnread(current => append ? current || rows.some(ticket => ticket.unread_for_staff) : rows.some(ticket => ticket.unread_for_staff));
    setSupportAdminHasMore(Boolean(result?.has_more));
    staffOffset.current = append ? offset + rows.length : Math.max(staffOffset.current, rows.length);
    return rows;
  }, [api, initData, isStaff, setSupportAdminTickets, setSupportAdminUnread, setSupportAdminHasMore]);

  const loadSupportConversation = useCallback(async (ticketId, beforeMessageId = null) => {
    const result = await api('support_conversation', {
      ticket_id: ticketId,
      ...(beforeMessageId ? { before_message_id: beforeMessageId } : {}),
    });
    updateConversation(setSupportTickets, ticketId, result || { messages: [], has_more: false }, Boolean(beforeMessageId));
    return result;
  }, [api, setSupportTickets]);

  const loadAdminSupportConversation = useCallback(async (ticketId, beforeMessageId = null) => {
    const result = await api('support_admin_conversation', {
      ticket_id: ticketId,
      ...(beforeMessageId ? { before_message_id: beforeMessageId } : {}),
    });
    updateConversation(setSupportAdminTickets, ticketId, result || { messages: [], has_more: false }, Boolean(beforeMessageId));
    return result;
  }, [api, setSupportAdminTickets]);

  const openSupportTicket = async (ticketId) => {
    setSupportSelectedTicketId(Number(ticketId));
    setSupportReplyDraft('');
    try {
      const result = await loadSupportConversation(ticketId);
      const latest = result?.messages?.at(-1);
      if (latest?.created_at) await api('support_mark_read', { ticket_id: ticketId, read_through: latest.created_at });
      setSupportTickets(current => current.map(ticket => Number(ticket.id) === Number(ticketId) ? { ...ticket, unread_for_user: false } : ticket));
      setSupportUnread(supportTickets.some(ticket => Number(ticket.id) !== Number(ticketId) && ticket.unread_for_user));
    } catch (err) {
      notify(err.message || 'Не удалось открыть обращение.');
    }
  };

  const openAdminSupportTicket = async (ticketId) => {
    setSupportAdminSelectedId(Number(ticketId));
    setSupportAdminReplyDraft('');
    try {
      const result = await loadAdminSupportConversation(ticketId);
      const latest = result?.messages?.at(-1);
      if (latest?.created_at) await api('support_admin_mark_read', { ticket_id: ticketId, read_through: latest.created_at });
      setSupportAdminTickets(current => current.map(ticket => Number(ticket.id) === Number(ticketId) ? { ...ticket, unread_for_staff: false } : ticket));
      setSupportAdminUnread(supportAdminTickets.some(ticket => Number(ticket.id) !== Number(ticketId) && ticket.unread_for_staff));
    } catch (err) {
      notify(err.message || 'Не удалось открыть обращение.');
    }
  };

  const loadMoreSupportMessages = async (ticketId) => {
    const ticket = supportTickets.find(item => Number(item.id) === Number(ticketId));
    if (!ticket?.messages_has_more || !ticket.messages_next_before) return;
    try {
      await loadSupportConversation(ticketId, ticket.messages_next_before);
    } catch (err) { notify(err.message || 'Не удалось загрузить историю.'); }
  };

  const loadMoreAdminSupportMessages = async (ticketId) => {
    const ticket = supportAdminTickets.find(item => Number(item.id) === Number(ticketId));
    if (!ticket?.messages_has_more || !ticket.messages_next_before) return;
    try {
      await loadAdminSupportConversation(ticketId, ticket.messages_next_before);
    } catch (err) { notify(err.message || 'Не удалось загрузить историю.'); }
  };

  const setAdminSupportStatus = async (ticketId, status) => {
    try {
      await api('support_admin_status', { ticket_id: ticketId, status });
      if (status === 'resolved' || status === 'closed') {
        setSupportAdminSelectedId(null);
        setSupportAdminReplyDraft('');
      } else if (status === 'in_progress') {
        setSupportAdminSelectedId(Number(ticketId));
        setSupportAdminView('active');
      }
      await loadAdminSupportTickets();
      notify(status === 'resolved' || status === 'closed'
        ? 'Обращение перемещено в архив.'
        : status === 'in_progress' ? 'Обращение взято в работу.' : 'Статус обращения обновлён.');
    } catch (err) { notify(err.message || 'Не удалось изменить статус.'); }
  };

  const createSupportTicket = async (event) => {
    event.preventDefault();
    if (state.supportSending) return;
    setSupportSending(true);
    try {
      const created = await api('support_create', {
        subject: supportSubject.trim(), category: supportCategory, message: supportMessage.trim(),
      });
      setSupportSubject('');
      setSupportMessage('');
      setSupportCreateOpen(false);
      userOffset.current = 0;
      await loadSupportTickets();
      setSupportSelectedTicketId(Number(created.id));
      await loadSupportConversation(created.id);
      notify('Обращение отправлено. Мы ответим здесь.');
    } catch (err) { notify(err.message || 'Не удалось отправить обращение.'); }
    finally { setSupportSending(false); }
  };

  const replySupportTicket = async (event) => {
    event.preventDefault();
    const message = supportReplyDraft.trim();
    if (!supportSelectedTicketId || message.length < 2 || state.supportSending) return;
    setSupportSending(true);
    try {
      await api('support_reply', { ticket_id: supportSelectedTicketId, message });
      setSupportReplyDraft('');
      await Promise.all([loadSupportTickets({ quiet: true }), loadSupportConversation(supportSelectedTicketId)]);
      notify('Сообщение отправлено.');
    } catch (err) { notify(err.message || 'Не удалось отправить сообщение.'); }
    finally { setSupportSending(false); }
  };

  const replyAdminSupportTicket = async (event) => {
    event.preventDefault();
    const message = state.supportAdminReplyDraft.trim();
    if (!supportAdminSelectedId || message.length < 2 || supportAdminSending) return;
    setSupportAdminSending(true);
    try {
      await api('support_admin_reply', { ticket_id: supportAdminSelectedId, message });
      setSupportAdminReplyDraft('');
      await Promise.all([loadAdminSupportTickets({ quiet: true }), loadAdminSupportConversation(supportAdminSelectedId)]);
      notify('Ответ отправлен пользователю.');
    } catch (err) { notify(err.message || 'Не удалось отправить ответ.'); }
    finally { setSupportAdminSending(false); }
  };

  useEffect(() => {
    if (!initData) return undefined;
    let active = true;
    const check = async () => {
      if (pollInFlight.current) return;
      pollInFlight.current = true;
      try {
        const [userResult, staffResult] = await Promise.all([
          api('support_list', { offset: 0 }),
          isStaff ? api('support_admin_list', { offset: 0 }) : Promise.resolve(null),
        ]);
        if (!active) return;
        const userRows = userResult?.tickets || [];
        setSupportTickets(current => mergeTicketRows(current, userRows, false));
        setSupportUnread(userRows.some(ticket => ticket.unread_for_user));
        setSupportHasMore(Boolean(userResult?.has_more));
        userOffset.current = Math.max(userOffset.current, userRows.length);
        if (isStaff && staffResult) {
          const staffRows = staffResult?.tickets || [];
          setSupportAdminTickets(current => mergeTicketRows(current, staffRows, false));
          setSupportAdminUnread(staffRows.some(ticket => ticket.unread_for_staff));
          setSupportAdminHasMore(Boolean(staffResult?.has_more));
          staffOffset.current = Math.max(staffOffset.current, staffRows.length);
        }
        if (supportSelectedTicketId) {
          const conversation = await api('support_conversation', { ticket_id: supportSelectedTicketId });
          if (!active) return;
          updateConversation(setSupportTickets, supportSelectedTicketId, conversation);
          const latest = conversation?.messages?.at(-1);
          if (latest?.created_at) {
            await api('support_mark_read', { ticket_id: supportSelectedTicketId, read_through: latest.created_at });
            if (!active) return;
            setSupportTickets(current => current.map(ticket => Number(ticket.id) === Number(supportSelectedTicketId) ? { ...ticket, unread_for_user: false } : ticket));
            setSupportUnread(userRows.some(ticket => Number(ticket.id) !== Number(supportSelectedTicketId) && ticket.unread_for_user));
          }
        }
        if (isStaff && supportAdminSelectedId) {
          const conversation = await api('support_admin_conversation', { ticket_id: supportAdminSelectedId });
          if (!active) return;
          updateConversation(setSupportAdminTickets, supportAdminSelectedId, conversation);
          const latest = conversation?.messages?.at(-1);
          if (latest?.created_at) {
            await api('support_admin_mark_read', { ticket_id: supportAdminSelectedId, read_through: latest.created_at });
            if (!active) return;
            setSupportAdminTickets(current => current.map(ticket => Number(ticket.id) === Number(supportAdminSelectedId) ? { ...ticket, unread_for_staff: false } : ticket));
            setSupportAdminUnread(staffResult?.tickets?.some(ticket => Number(ticket.id) !== Number(supportAdminSelectedId) && ticket.unread_for_staff) || false);
          }
        }
      } catch {
        // Ошибки отдельного цикла не ломают следующий опрос.
      } finally {
        pollInFlight.current = false;
      }
    };
    check();
    const timer = window.setInterval(check, supportSelectedTicketId || supportAdminSelectedId ? 5000 : 30000);
    return () => { active = false; window.clearInterval(timer); };
  }, [
    api, initData, isStaff, supportSelectedTicketId, supportAdminSelectedId,
    setSupportTickets, setSupportUnread, setSupportHasMore, setSupportAdminTickets,
    setSupportAdminUnread, setSupportAdminHasMore,
  ]);

  return {
    loadSupportTickets, loadAdminSupportTickets,
    openSupportTicket, openAdminSupportTicket,
    loadMoreSupportMessages, loadMoreAdminSupportMessages,
    loadMoreSupportTickets: () => loadSupportTickets({ append: true }),
    loadMoreAdminSupportTickets: () => loadAdminSupportTickets({ append: true }),
    setAdminSupportStatus, createSupportTicket, replySupportTicket, replyAdminSupportTicket,
  };
}
