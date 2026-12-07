import { useCallback, useRef } from 'react';
import { STAFF } from '../../config/appConfig.js';

/**
 * Независимые загрузчики данных аккаунта и рабочих разделов.
 *
 * Профиль — критичные данные для входа в приложение. История правок и
 * обращения поддержки — дополнительные разделы: их временный сбой или
 * медленный ответ не должны задерживать показ профиля.
 */
export default function useAppDataLoaders({
  api, initData, me, canManage, loadPromotionAdmin,
  setMe, setSupportTickets, setSupportUnread,
  setQueue, setQueueCursors, setQueueHasMore, setQueueLoadingMore,
  setStats, setAdminItems, setSupportAdminTickets, setSupportAdminUnread, setSupportLoading,
}) {
  const loadMeRequestIdRef = useRef(0);
  const supportTicketsRequestIdRef = useRef(0);

  const loadMe = useCallback(async () => {
    if (!initData) {
      loadMeRequestIdRef.current += 1;
      supportTicketsRequestIdRef.current += 1;
      setMe(null);
      setSupportTickets([]);
      setSupportUnread(false);
      return;
    }

    const requestId = ++loadMeRequestIdRef.current;
    const supportRequestId = ++supportTicketsRequestIdRef.current;
    let hasResolvedEdits = false;
    let resolvedEdits = [];

    // Дополнительные данные запрашиваются параллельно, но не блокируют профиль.
    const editsRequest = api('my_edits')
      .then((edits) => {
        resolvedEdits = edits || [];
        hasResolvedEdits = true;
        setMe((current) => {
          if (requestId !== loadMeRequestIdRef.current || !current) return current;
          return { ...current, community_edits: resolvedEdits };
        });
      })
      .catch(() => {
        if (requestId === loadMeRequestIdRef.current) {
          console.warn('[APP DATA] Community edit history is temporarily unavailable');
        }
      });

    const ticketsRequest = api('support_list')
      .then((result) => {
        const tickets = result || [];
        if (supportRequestId !== supportTicketsRequestIdRef.current) return;
        setSupportTickets(tickets);
        setSupportUnread(tickets.some((ticket) => ticket.unread_for_user));
      })
      .catch(() => {
        if (supportRequestId === supportTicketsRequestIdRef.current) {
          console.warn('[APP DATA] User support tickets are temporarily unavailable');
        }
      });

    const profile = await api('me');
    setMe((current) => {
      if (requestId !== loadMeRequestIdRef.current) return current;
      if (!profile) return null;
      return {
        ...profile,
        community_edits: hasResolvedEdits
          ? resolvedEdits
          : current?.community_edits || [],
      };
    });

    // Не ждём необязательные запросы, но обрабатываем их ошибки внутри цепочек.
    void Promise.all([editsRequest, ticketsRequest]);
  }, [api, initData, setMe, setSupportTickets, setSupportUnread]);

  const loadAdminRequestIdRef = useRef(0);
  const queueGenerationRef = useRef(0);
  const queueCursorRef = useRef({ reports: null, submissions: null, edits: null });
  const queueLoadingMoreRef = useRef(false);

  const loadAdmin = useCallback(async () => {
    if (!initData || !STAFF.includes(me?.role)) {
      queueGenerationRef.current += 1;
      queueLoadingMoreRef.current = false;
      setQueueLoadingMore(false);
      loadAdminRequestIdRef.current += 1;
      return;
    }

    const requestId = ++loadAdminRequestIdRef.current;
    queueGenerationRef.current += 1;
    queueLoadingMoreRef.current = false;
    setQueueLoadingMore(false);
    const isCurrentRequest = () => requestId === loadAdminRequestIdRef.current;

    const [queueResult, statsResult, supportResult] = await Promise.allSettled([
      api('queue'),
      api('stats'),
      api('support_admin_list'),
    ]);

    // A newer admin refresh may have completed while these requests were pending.
    if (!isCurrentRequest()) return;

    if (queueResult.status === 'fulfilled') {
      const page = queueResult.value || {};
      const items = Array.isArray(page) ? page : (page.items || []);
      const cursors = page.cursors || { reports: { done: true }, submissions: { done: true }, edits: { done: true } };
      const hasMore = Object.values(page.has_more || {}).some(Boolean);
      queueCursorRef.current = cursors;
      setQueue(items);
      setQueueCursors(cursors);
      setQueueHasMore(hasMore);
    } else {
      console.warn('[APP DATA] Moderation queue is temporarily unavailable');
    }

    if (statsResult.status === 'fulfilled') {
      setStats(statsResult.value || null);
    } else {
      console.warn('[APP DATA] Admin statistics are temporarily unavailable');
    }

    if (supportResult.status === 'fulfilled') {
      const tickets = supportResult.value || [];
      setSupportAdminTickets(tickets);
      setSupportAdminUnread(tickets.some((ticket) => ticket.unread_for_staff));
    } else {
      console.warn('[APP DATA] Admin support tickets are temporarily unavailable');
    }

    if (canManage && isCurrentRequest()) {
      try {
        const items = await api('admin_list', { deleted: false });
        if (isCurrentRequest()) setAdminItems(items || []);
      } catch {
        if (isCurrentRequest()) {
          console.warn('[APP DATA] Admin community list is temporarily unavailable');
        }
      }
    }

    if (['master_admin', 'admin'].includes(me?.role) && isCurrentRequest()) {
      await loadPromotionAdmin().catch(() => {});
    }
  }, [
    api, initData, me?.role, canManage, loadPromotionAdmin,
    setQueue, setQueueCursors, setQueueHasMore, setQueueLoadingMore,
    setStats, setAdminItems, setSupportAdminTickets, setSupportAdminUnread,
  ]);

  const loadMoreQueue = useCallback(async () => {
    if (!initData || !STAFF.includes(me?.role) || queueLoadingMoreRef.current) return;
    const cursors = queueCursorRef.current;
    if (!Object.values(cursors).some((cursor) => cursor && cursor.done !== true)) return;

    const generation = queueGenerationRef.current;
    queueLoadingMoreRef.current = true;
    setQueueLoadingMore(true);
    try {
      const page = await api('queue', { cursors });
      if (generation !== queueGenerationRef.current) return;
      const items = page?.items || [];
      setQueue((current) => {
        const merged = new Map(current.map((item) => [String(item.type) + '-' + String(item.id), item]));
        for (const item of items) merged.set(String(item.type) + '-' + String(item.id), item);
        const streamOrder = { report: 0, submission: 1, edit: 2 };
        return [...merged.values()].sort((a, b) => (streamOrder[a.type] ?? 3) - (streamOrder[b.type] ?? 3));
      });
      queueCursorRef.current = page?.cursors || cursors;
      setQueueCursors(queueCursorRef.current);
      setQueueHasMore(Object.values(page?.has_more || {}).some(Boolean));
    } finally {
      if (generation === queueGenerationRef.current) {
        queueLoadingMoreRef.current = false;
        setQueueLoadingMore(false);
      }
    }
  }, [api, initData, me?.role, setQueue, setQueueCursors, setQueueHasMore, setQueueLoadingMore]);

  const loadSupportTickets = useCallback(async () => {
    if (!initData) return;
    const requestId = ++supportTicketsRequestIdRef.current;
    setSupportLoading(true);
    try {
      const tickets = await api('support_list') || [];
      if (requestId !== supportTicketsRequestIdRef.current) return;
      setSupportTickets(tickets);
      setSupportUnread(tickets.some((ticket) => ticket.unread_for_user));
    } catch (err) {
      // Не показываем ошибку запроса, который уже вытеснен более свежим.
      if (requestId === supportTicketsRequestIdRef.current) throw err;
    } finally {
      if (requestId === supportTicketsRequestIdRef.current) setSupportLoading(false);
    }
  }, [api, initData, setSupportLoading, setSupportTickets, setSupportUnread]);

  return { loadMe, loadAdmin, loadMoreQueue, loadSupportTickets };
}
