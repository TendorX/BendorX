export function createSupportActions({
  api, supportSending, setSupportSending, supportSubject, supportCategory, supportMessage,
  setSupportSubject, setSupportMessage, setSupportCreateOpen, loadSupportTickets,
  setSupportSelectedTicketId, notify, supportReplyDraft, supportSelectedTicketId,
  setSupportReplyDraft, supportAdminReplyDraft, supportAdminSelectedId,
  supportAdminSending, setSupportAdminSending, setSupportAdminReplyDraft, loadAdmin
}) {
  const createSupportTicket = async (event) => {
    event.preventDefault();
    if (supportSending) return;
    setSupportSending(true);
    try {
      const created = await api('support_create', { subject: supportSubject.trim(), category: supportCategory, message: supportMessage.trim() });
      setSupportSubject(''); setSupportMessage(''); setSupportCreateOpen(false);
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

  return { createSupportTicket, replySupportTicket, replyAdminSupportTicket };
}
