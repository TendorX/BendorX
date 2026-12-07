import { useState } from 'react';

/** Локальное состояние пользовательской и административной поддержки. */
export default function useSupportState() {
  const [supportTickets, setSupportTickets] = useState([]);
  const [supportUnread, setSupportUnread] = useState(false);
  const [supportHasMore, setSupportHasMore] = useState(false);
  const [supportAdminUnread, setSupportAdminUnread] = useState(false);
  const [supportAdminHasMore, setSupportAdminHasMore] = useState(false);
  const [supportLoading, setSupportLoading] = useState(false);
  const [supportCreateOpen, setSupportCreateOpen] = useState(false);
  const [supportSubject, setSupportSubject] = useState('');
  const [supportCategory, setSupportCategory] = useState('technical');
  const [supportMessage, setSupportMessage] = useState('');
  const [supportReplyDraft, setSupportReplyDraft] = useState('');
  const [supportSelectedTicketId, setSupportSelectedTicketId] = useState(null);
  const [supportSending, setSupportSending] = useState(false);
  const [supportAdminTickets, setSupportAdminTickets] = useState([]);
  const [supportAdminSelectedId, setSupportAdminSelectedId] = useState(null);
  const [supportAdminOpen, setSupportAdminOpen] = useState(false);
  const [supportAdminView, setSupportAdminView] = useState('active');
  const [supportAdminReplyDraft, setSupportAdminReplyDraft] = useState('');
  const [supportAdminSending, setSupportAdminSending] = useState(false);

  return {
    supportTickets, setSupportTickets, supportUnread, setSupportUnread,
    supportHasMore, setSupportHasMore, supportAdminUnread, setSupportAdminUnread,
    supportAdminHasMore, setSupportAdminHasMore,
    supportLoading, setSupportLoading, supportCreateOpen, setSupportCreateOpen,
    supportSubject, setSupportSubject, supportCategory, setSupportCategory,
    supportMessage, setSupportMessage, supportReplyDraft, setSupportReplyDraft,
    supportSelectedTicketId, setSupportSelectedTicketId, supportSending, setSupportSending,
    supportAdminTickets, setSupportAdminTickets, supportAdminSelectedId, setSupportAdminSelectedId,
    supportAdminOpen, setSupportAdminOpen, supportAdminView, setSupportAdminView,
    supportAdminReplyDraft, setSupportAdminReplyDraft, supportAdminSending, setSupportAdminSending,
  };
}
