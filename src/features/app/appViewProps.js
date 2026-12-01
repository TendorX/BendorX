/** Сборка данных экрана и props административных/модальных слоёв. */

export function buildAppScreenData({
  view, initData, parseTelegramLink, fmt, telegramUser, unreadNoteCount,
  isStaff, unreadNotes, supportStatusLabel, supportCategoryLabel, adminProps,
}) {
  return {
    ...view,
    initData, parseTelegramLink, fmt, telegramUser, unreadNoteCount,
    isStaff, unreadNotes, supportStatusLabel, supportCategoryLabel,
    adminProps,
  };
}

export function buildAppAdminProps(props) {
  return {
    avatarUrl: props.avatarUrl,
    categoryNames: props.categoryNames,
    stats: props.stats,
    setSupportAdminOpen: props.setSupportAdminOpen,
    supportAdminUnread: props.supportAdminUnread,
    promotionAdminRows: props.promotionAdminRows,
    setPromotionAdminOpen: props.setPromotionAdminOpen,
    setPromotionAdminAddOpen: props.setPromotionAdminAddOpen,
    loadPromotionAdmin: props.loadPromotionAdmin,
    promotionAdminOpen: props.promotionAdminOpen,
    promotionAdminAddOpen: props.promotionAdminAddOpen,
    promotionAdminCommunityQuery: props.promotionAdminCommunityQuery,
    setPromotionAdminCommunityQuery: props.setPromotionAdminCommunityQuery,
    adminItems: props.adminItems,
    promotionAdminCommunityId: props.promotionAdminCommunityId,
    setPromotionAdminCommunityId: props.setPromotionAdminCommunityId,
    promotionAdminDuration: props.promotionAdminDuration,
    setPromotionAdminDuration: props.setPromotionAdminDuration,
    promotionAdminAllowReplacement: props.promotionAdminAllowReplacement,
    setPromotionAdminAllowReplacement: props.setPromotionAdminAllowReplacement,
    promotionAdminSaving: props.promotionAdminSaving,
    createAdminPromotion: props.createAdminPromotion,
    promotionAdminSelected: props.promotionAdminSelected,
    openPromotionAdminDetail: props.openPromotionAdminDetail,
    promotionAdminConfirm: props.promotionAdminConfirm,
    promotionAdminConfirming: props.promotionAdminConfirming,
    setPromotionAdminConfirm: props.setPromotionAdminConfirm,
    confirmPromotionAdminAction: props.confirmPromotionAdminAction,
    promotionAdminDayDelta: props.promotionAdminDayDelta,
    setPromotionAdminDayDelta: props.setPromotionAdminDayDelta,
    promotionAdminForeverDraft: props.promotionAdminForeverDraft,
    setPromotionAdminForeverDraft: props.setPromotionAdminForeverDraft,
    promotionAdminFiniteDays: props.promotionAdminFiniteDays,
    setPromotionAdminFiniteDays: props.setPromotionAdminFiniteDays,
    staffQuery: props.staffQuery,
    setStaffQuery: props.setStaffQuery,
    staffLoading: props.staffLoading,
    searchStaff: props.searchStaff,
    staffResult: props.staffResult,
    staffSaving: props.staffSaving,
    changeStaffRole: props.changeStaffRole,
    staffMembers: props.staffMembers,
    loadStaff: props.loadStaff,
    queue: props.queue,
    setReportReviewComment: props.setReportReviewComment,
    setSelectedQueueItem: props.setSelectedQueueItem,
    canModerate: props.canModerate,
    moderateEdit: props.moderateEdit,
    moderate: props.moderate,
    setRejecting: props.setRejecting,
    setRejectReason: props.setRejectReason,
    canManage: props.canManage,
    adminCommunityCounts: props.adminCommunityCounts,
    adminCommunityTab: props.adminCommunityTab,
    setAdminCommunityTab: props.setAdminCommunityTab,
    adminCommunityQuery: props.adminCommunityQuery,
    setAdminCommunityQuery: props.setAdminCommunityQuery,
    filteredAdminItems: props.filteredAdminItems,
    openAdminCommunity: props.openAdminCommunity,
    adminFreeze: props.adminFreeze,
    adminRestore: props.adminRestore,
    adminDelete: props.adminDelete,
    adminPurge: props.adminPurge,
  };
}

export function buildAppModalProps({
  promotion, communityEdit, moderation, support,
}) {
  return {
    promotionProps: promotion,
    communityEditProps: communityEdit,
    moderationProps: moderation,
    supportProps: support,
  };
}
