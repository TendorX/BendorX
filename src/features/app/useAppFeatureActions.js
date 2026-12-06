import useAppCatalogFeatures from './useAppCatalogFeatures.js';
import useAppPromotionFeatures from './useAppPromotionFeatures.js';
import useAppDataRuntime from './useAppDataRuntime.js';
import useAppPublicationFeatures from './useAppPublicationFeatures.js';
import useAppCommunityFeatures from './useAppCommunityFeatures.js';
import useAppAdminFeatures from './useAppAdminFeatures.js';
import useAppLifecycle from './useAppLifecycle.js';
import useAppSupportFeatures from './useAppSupportFeatures.js';
import useSuggestionActions from '../suggestions/useSuggestionActions.js';

/** Оркестрирует пользовательские, каталожные, административные и поддерживающие сценарии. */
export default function useAppFeatureActions({
  coreState, workflowState, supportState, api, notify, initData, tg, supabase,
  votedIds, favoriteIds, isStaff,
}) {
  const me = coreState.me;
  const tab = coreState.tab;
  const canManage = ['master_admin', 'admin', 'moderator'].includes(me?.role);

  const catalog = useAppCatalogFeatures({
    catalog: {
      supabase, tab, catalogType: coreState.catalogType,
      query: coreState.query, category: coreState.category, sort: coreState.sort,
      leaderboardMetric: coreState.leaderboardMetric,
      leaderboardPeriod: coreState.leaderboardPeriod,
      leaderboardKind: coreState.leaderboardKind,
      setCategories: coreState.setCategories,
      setCommunities: coreState.setCommunities,
      setCatalogTotals: coreState.setCatalogTotals,
      setMedia: coreState.setMedia,
      setLeaderboard: coreState.setLeaderboard,
      setLeaderboardLoading: coreState.setLeaderboardLoading,
    },
    navigation: {
      tab, query: coreState.query, catalogType: coreState.catalogType,
      setCatalogType: coreState.setCatalogType, notify,
      setTab: coreState.setTab, setQuery: coreState.setQuery,
      setCategory: coreState.setCategory, setSort: coreState.setSort,
    },
  });

  const promotion = useAppPromotionFeatures({
    promotion: {
      api, notify, initData, me, tg, supabase,
      promotionTelegramLink: coreState.promotionTelegramLink,
      promotionCommunityId: coreState.promotionCommunityId,
      promotionDuration: coreState.promotionDuration,
      promotionAdminCommunityId: coreState.promotionAdminCommunityId,
      promotionAdminDuration: coreState.promotionAdminDuration,
      promotionAdminAllowReplacement: coreState.promotionAdminAllowReplacement,
      promotionAdminSelected: coreState.promotionAdminSelected,
      promotionAdminDayDelta: coreState.promotionAdminDayDelta,
      promotionAdminForeverDraft: coreState.promotionAdminForeverDraft,
      promotionAdminFiniteDays: coreState.promotionAdminFiniteDays,
      promotionAdminConfirm: coreState.promotionAdminConfirm,
      promotionAdminConfirming: coreState.promotionAdminConfirming,
      setActivePromotions: coreState.setActivePromotions,
      setPromotionAdminRows: coreState.setPromotionAdminRows,
      setPromotionAdminSelected: coreState.setPromotionAdminSelected,
      setPromotionAdminConfirm: coreState.setPromotionAdminConfirm,
      setPromotionPreviewLoading: coreState.setPromotionPreviewLoading,
      setPromotionPreview: coreState.setPromotionPreview,
      setPromotionAvatarPath: coreState.setPromotionAvatarPath,
      setPromotionCommunityId: coreState.setPromotionCommunityId,
      setPromotionPreviewMessage: coreState.setPromotionPreviewMessage,
      setPromotionPurchasing: coreState.setPromotionPurchasing,
      setPromotionOpen: coreState.setPromotionOpen,
      setPromotionAdminSaving: coreState.setPromotionAdminSaving,
      setPromotionAdminCommunityId: coreState.setPromotionAdminCommunityId,
      setPromotionAdminAllowReplacement: coreState.setPromotionAdminAllowReplacement,
      setPromotionAdminDayDelta: coreState.setPromotionAdminDayDelta,
      setPromotionAdminForeverDraft: coreState.setPromotionAdminForeverDraft,
      setPromotionAdminFiniteDays: coreState.setPromotionAdminFiniteDays,
      setPromotionAdminConfirming: coreState.setPromotionAdminConfirming,
    },
    promoPost: {
      api, notify, promoPostCommunity: workflowState.promoPostCommunity,
      setPromoPostChats: workflowState.setPromoPostChats,
      setPromoPostChatId: workflowState.setPromoPostChatId,
      setPromoPostText: workflowState.setPromoPostText,
      setPromoPostStep: workflowState.setPromoPostStep,
      setPromoPostLoading: workflowState.setPromoPostLoading,
      setPromoPostPublishing: workflowState.setPromoPostPublishing,
      setPromoPostResult: workflowState.setPromoPostResult,
      setPromoPostOpen: workflowState.setPromoPostOpen,
      setPromoPostCommunity: workflowState.setPromoPostCommunity,
    },
  });

  const runtime = useAppDataRuntime({
    api, initData, coreState, workflowState, supportState,
    canManage, isStaff, loadPromotionAdmin: promotion.loadPromotionAdmin,
    loadPublic: catalog.loadPublic, loadPromotions: promotion.loadPromotions,
  });

  const publication = useAppPublicationFeatures({
    api, notify, supabase,
    editingPublication: coreState.editingPublication,
    editDraft: coreState.editDraft,
    editImageFile: coreState.editImageFile,
    adminEditReason: workflowState.adminEditReason,
    selectedPublication: coreState.selectedPublication,
    setEditingPublication: coreState.setEditingPublication,
    setEditDraft: coreState.setEditDraft,
    setEditImageFile: coreState.setEditImageFile,
    setEditImagePreview: coreState.setEditImagePreview,
    setEditSubmitting: coreState.setEditSubmitting,
    setAdminEditReason: workflowState.setAdminEditReason,
    setDetails: coreState.setDetails,
    setSelectedPublication: coreState.setSelectedPublication,
    reloadEverything: runtime.reloadEverything,
  });

  const community = useAppCommunityFeatures({
    communityActions: {
      api, initData, votedIds, favoriteIds,
      setMe: coreState.setMe,
      setVoteNoticeIds: workflowState.setVoteNoticeIds,
      setDetails: coreState.setDetails,
      notify, reloadEverything: runtime.reloadEverything, loadMe: runtime.loadMe,
    },
    addCommunityFlow: {
      api, notify, supabase,
      add: workflowState.add,
      setAdd: workflowState.setAdd,
      imageFile: workflowState.imageFile,
      setImageFile: workflowState.setImageFile,
      setImagePreview: workflowState.setImagePreview,
      privateCommunityChatId: workflowState.privateCommunityChatId,
      setPrivateCommunityChatId: workflowState.setPrivateCommunityChatId,
      connectedCommunityChatId: workflowState.connectedCommunityChatId,
      setConnectedCommunityChatId: workflowState.setConnectedCommunityChatId,
      setAddCategoriesOpen: workflowState.setAddCategoriesOpen,
      setSubmitting: workflowState.setSubmitting,
      reloadEverything: runtime.reloadEverything,
      setTab: coreState.setTab,
      setPromoPostCommunity: workflowState.setPromoPostCommunity,
      setPromoPostChats: workflowState.setPromoPostChats,
      setPromoPostChatId: workflowState.setPromoPostChatId,
      setPromoPostText: workflowState.setPromoPostText,
      setPromoPostResult: workflowState.setPromoPostResult,
      setPromoPostStep: workflowState.setPromoPostStep,
      setPromoPostOpen: workflowState.setPromoPostOpen,
      telegramPreviewRequestRef: workflowState.telegramPreviewRequestRef,
      setFetchingTelegramInfo: workflowState.setFetchingTelegramInfo,
      setTelegramInfoLoaded: workflowState.setTelegramInfoLoaded,
      setTelegramAvatarLoaded: workflowState.setTelegramAvatarLoaded,
      setConnectedCommunitiesLoading: workflowState.setConnectedCommunitiesLoading,
      setConnectedCommunitiesOpen: workflowState.setConnectedCommunitiesOpen,
      setConnectedCommunities: workflowState.setConnectedCommunities,
    },
  });

  const admin = useAppAdminFeatures({
    moderation: {
      api, notify, reloadEverything: runtime.reloadEverything,
      reportOpen: coreState.reportOpen,
      setRejecting: workflowState.setRejecting,
      setRejectReason: workflowState.setRejectReason,
      setSelectedQueueItem: workflowState.setSelectedQueueItem,
      details: coreState.details,
      setDetails: coreState.setDetails,
      setReportCategory: coreState.setReportCategory,
      setReportReason: coreState.setReportReason,
      setReportMode: coreState.setReportMode,
      setReportOpen: coreState.setReportOpen,
      setSupportSelectedTicketId: supportState.setSupportSelectedTicketId,
      setSupportCategory: supportState.setSupportCategory,
      setSupportSubject: supportState.setSupportSubject,
      setSupportMessage: supportState.setSupportMessage,
      setSupportCreateOpen: supportState.setSupportCreateOpen,
      setTab: coreState.setTab,
      reportSubmitting: coreState.reportSubmitting,
      setReportSubmitting: coreState.setReportSubmitting,
      reportCategory: coreState.reportCategory,
      reportReason: coreState.reportReason,
      reportReviewComment: workflowState.reportReviewComment,
      setReportReviewComment: workflowState.setReportReviewComment,
      setReportActionItem: workflowState.setReportActionItem,
      setReportActionReason: workflowState.setReportActionReason,
      communityAction: workflowState.communityAction,
      communityActionReason: workflowState.communityActionReason,
      setCommunityAction: workflowState.setCommunityAction,
      setCommunityActionReason: workflowState.setCommunityActionReason,
      setCommunityActionSaving: workflowState.setCommunityActionSaving,
    },
    communityAdmin: {
      api, notify, me,
      ownerVerifiedSaving: workflowState.ownerVerifiedSaving,
      setOwnerVerifiedSaving: workflowState.setOwnerVerifiedSaving,
      setDetails: coreState.setDetails,
      setAdminInsights: workflowState.setAdminInsights,
      setAdminInsightsLoading: workflowState.setAdminInsightsLoading,
      setAdminItems: workflowState.setAdminItems,
      setSelectedPublication: coreState.setSelectedPublication,
      setPublicationStats: coreState.setPublicationStats,
      setPublicationStatsLoading: coreState.setPublicationStatsLoading,
      setTab: coreState.setTab,
    },
    communityData: [
      workflowState.adminItems, workflowState.adminCommunityTab,
      workflowState.adminCommunityQuery,
    ],
    staff: {
      api, notify, initData, me,
      staffQuery: workflowState.staffQuery,
      setStaffQuery: workflowState.setStaffQuery,
      setStaffResult: workflowState.setStaffResult,
      setStaffMembers: workflowState.setStaffMembers,
      setStaffLoading: workflowState.setStaffLoading,
      setStaffSaving: workflowState.setStaffSaving,
      loadMe: runtime.loadMe,
    },
  });

  useAppLifecycle({
    tg, refresh: runtime.refresh, initData,
    loadPromotions: promotion.loadPromotions,
    details: coreState.details, setDetails: coreState.setDetails,
    tab, loadAdmin: runtime.loadAdmin, isStaff, me,
    loadStaff: admin.loadStaff, loadLeaderboard: catalog.loadLeaderboard,
    notify, loadSupportTickets: runtime.loadSupportTickets,
  });

  const support = useAppSupportFeatures({
    support: {
      api, notify, initData, isStaff,
      loadSupportTickets: runtime.loadSupportTickets,
      loadAdmin: runtime.loadAdmin,
      state: supportState,
    },
    notifications: {
      api, loadMe: runtime.loadMe, notify,
      setNotesDeleting: workflowState.setNotesDeleting,
    },
  });

  const suggestions = useSuggestionActions({
    api, notify, setTab: coreState.setTab,
    suggestionDraft: workflowState.suggestionDraft,
    setSuggestionDraft: workflowState.setSuggestionDraft,
    suggestionSending: workflowState.suggestionSending,
    setSuggestionSending: workflowState.setSuggestionSending,
  });

  return {
    ...catalog,
    ...promotion,
    ...runtime,
    ...publication,
    ...community,
    ...admin,
    ...support,
    ...suggestions,
  };
}
