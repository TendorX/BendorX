import useAppNavigation from '../navigation/useAppNavigation.js';
import useNotificationSync from '../notifications/useNotificationSync.js';
import useTelegramActions from '../telegram/useTelegramActions.js';
import useToast from '../notifications/useToast.js';
import useApiClient from '../../services/useApiClient.js';

/** Подключает навигацию, API, Telegram-действия и синхронизацию уведомлений. */
export default function useAppRuntimeServices({
  tg, initData, coreState, workflowState, supportState,
  tab, unreadNoteCount, subscription, me,
}) {
  const notify = useToast(coreState.setToast);

  useAppNavigation({
    tg,
    notify,
    state: {
      supportAdminSelectedId: supportState.supportAdminSelectedId,
      setSupportAdminSelectedId: supportState.setSupportAdminSelectedId,
      supportAdminReplyDraft: supportState.supportAdminReplyDraft,
      setSupportAdminReplyDraft: supportState.setSupportAdminReplyDraft,
      supportAdminOpen: supportState.supportAdminOpen,
      setSupportAdminOpen: supportState.setSupportAdminOpen,
      supportSelectedTicketId: supportState.supportSelectedTicketId,
      setSupportSelectedTicketId: supportState.setSupportSelectedTicketId,
      supportReplyDraft: supportState.supportReplyDraft,
      setSupportReplyDraft: supportState.setSupportReplyDraft,
      supportCreateOpen: supportState.supportCreateOpen,
      setSupportCreateOpen: supportState.setSupportCreateOpen,
      reportOpen: coreState.reportOpen,
      setReportOpen: coreState.setReportOpen,
      details: coreState.details,
      setDetails: coreState.setDetails,
      promotionOpen: coreState.promotionOpen,
      setPromotionOpen: coreState.setPromotionOpen,
      promoPostOpen: workflowState.promoPostOpen,
      setPromoPostOpen: workflowState.setPromoPostOpen,
      editingPublication: coreState.editingPublication,
      setEditingPublication: coreState.setEditingPublication,
      editSubmitting: coreState.editSubmitting,
      selectedQueueItem: workflowState.selectedQueueItem,
      setSelectedQueueItem: workflowState.setSelectedQueueItem,
      selectedPublication: coreState.selectedPublication,
      setSelectedPublication: coreState.setSelectedPublication,
      rejecting: workflowState.rejecting,
      setRejecting: workflowState.setRejecting,
      reportActionItem: workflowState.reportActionItem,
      setReportActionItem: workflowState.setReportActionItem,
      communityAction: workflowState.communityAction,
      setCommunityAction: workflowState.setCommunityAction,
      communityActionSaving: workflowState.communityActionSaving,
      connectedCommunitiesOpen: workflowState.connectedCommunitiesOpen,
      setConnectedCommunitiesOpen: workflowState.setConnectedCommunitiesOpen,
      addCategoriesOpen: workflowState.addCategoriesOpen,
      setAddCategoriesOpen: workflowState.setAddCategoriesOpen,
      showThemePicker: workflowState.showThemePicker,
      setShowThemePicker: workflowState.setShowThemePicker,
      searchOpen: coreState.searchOpen,
      setSearchOpen: coreState.setSearchOpen,
      mobileMenu: coreState.mobileMenu,
      setMobileMenu: coreState.setMobileMenu,
      profilePage: coreState.profilePage,
      setProfilePage: coreState.setProfilePage,
      tab: coreState.tab,
      setTab: coreState.setTab,
      homeExitArmed: coreState.homeExitArmed,
      setHomeExitArmed: coreState.setHomeExitArmed,
    },
  });

  const api = useApiClient(initData);
  useNotificationSync({
    tab, initData, unreadNoteCount, api, notify,
    setMe: coreState.setMe, subscription, me,
  });
  const telegram = useTelegramActions({ api, initData, tg, notify });

  return { notify, api, ...telegram };
}
