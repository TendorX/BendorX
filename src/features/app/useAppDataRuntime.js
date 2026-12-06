import useAppDataLoaders from './useAppDataLoaders.js';
import useAppRefresh from './useAppRefresh.js';
import useAppReload from './useAppReload.js';

/** Связывает загрузку данных, проверку доступа и полное обновление приложения. */
export default function useAppDataRuntime({
  api, initData, coreState, workflowState, supportState,
  canManage, isStaff, loadPromotionAdmin, loadPublic, loadPromotions,
}) {
  const { me } = coreState;
  const { loadMe, loadAdmin, loadMoreQueue, loadSupportTickets } = useAppDataLoaders({
    api, initData, me, canManage, loadPromotionAdmin,
    setMe: coreState.setMe,
    setSupportTickets: supportState.setSupportTickets,
    setSupportUnread: supportState.setSupportUnread,
    setQueue: workflowState.setQueue,
    setQueueCursors: workflowState.setQueueCursors,
    setQueueHasMore: workflowState.setQueueHasMore,
    setQueueLoadingMore: workflowState.setQueueLoadingMore,
    setStats: workflowState.setStats,
    setAdminItems: workflowState.setAdminItems,
    setSupportAdminTickets: supportState.setSupportAdminTickets,
    setSupportAdminUnread: supportState.setSupportAdminUnread,
    setSupportLoading: supportState.setSupportLoading,
  });

  const refresh = useAppRefresh({
    api, initData, loadPublic, loadMe, loadPromotions,
    setRefreshing: coreState.setRefreshing,
    setLoading: coreState.setLoading,
    setError: coreState.setError,
    setSubscription: coreState.setSubscription,
    setMe: coreState.setMe,
  });

  const reloadEverything = useAppReload({
    loadPublic, initData, loadMe, isStaff, loadAdmin,
  });

  return { loadMe, loadAdmin, loadMoreQueue, loadSupportTickets, refresh, reloadEverything };
}
