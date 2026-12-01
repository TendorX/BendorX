import { useCallback } from 'react';
import { STAFF } from '../../config/appConfig.js';

/** Загрузчики профиля, административной панели и обращений поддержки. */
export default function useAppDataLoaders({
  api, initData, me, canManage, loadPromotionAdmin,
  setMe, setSupportTickets, setSupportUnread,
  setQueue, setStats, setAdminItems, setSupportAdminTickets,
  setSupportAdminUnread, setSupportLoading,
}) {
  const loadMe = useCallback(async () => {
    if (!initData) { setMe(null); return; }
    const [data, edits, tickets] = await Promise.all([api('me'), api('my_edits'), api('support_list')]);
    setMe(data ? { ...data, community_edits: edits || [] } : null);
    setSupportTickets(tickets || []);
    setSupportUnread((tickets || []).some(ticket => ticket.unread_for_user));
  }, [api, initData]);

  const loadAdmin = useCallback(async () => {
    if (!initData || !STAFF.includes(me?.role)) return;
    const [q, s, support] = await Promise.all([api('queue'), api('stats'), api('support_admin_list')]);
    const all = canManage ? await api('admin_list', { deleted: false }) : [];
    setQueue(q || []);
    setStats(s || null);
    setAdminItems(all || []);
    setSupportAdminTickets(support || []);
    setSupportAdminUnread((support || []).some(ticket => ticket.unread_for_staff));
    if (['master_admin', 'admin'].includes(me?.role)) await loadPromotionAdmin().catch(() => {});
  }, [api, initData, me?.role, canManage, loadPromotionAdmin]);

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
  }, [api, initData]);

  return { loadMe, loadAdmin, loadSupportTickets };
}
