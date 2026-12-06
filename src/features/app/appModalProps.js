/** Сборка props для модальных окон приложения. */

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

export function buildAppModalLayerProps({
  coreState, workflowState, supportState, view, actions, config, initData,
}) {
  const {
    promotionOpen, setPromotionOpen, promotionCommunityId, setPromotionCommunityId,
    promotionDuration, setPromotionDuration, promotionPurchasing,
    editingPublication, editDraft, setEditingPublication, editSubmitting,
    setEditDraft, editImagePreview, setEditImageFile, setEditImagePreview,
    reportOpen, details, setReportOpen, reportSubmitting, reportMode, setReportMode,
    reportCategory, setReportCategory, reportReason, setReportReason,
  } = coreState;
  const {
    promoPostOpen, setPromoPostOpen, promoPostStep, promoPostCommunity,
    promoPostLoading, promoPostChats, promoPostText, setPromoPostText,
    promoPostChatId, promoPostPublishing, promoPostResult,
    adminEditReason, setAdminEditReason, selectedQueueItem, setSelectedQueueItem,
    reportReviewComment, setReportReviewComment, setReportActionItem,
    setReportActionChoice, setReportActionReason, rejecting, setRejecting,
    setRejectReason, reportActionItem, reportActionChoice, reportActionReason,
    communityAction, communityActionSaving, setCommunityAction,
    communityActionReason, setCommunityActionReason,
  } = workflowState;
  const {
    supportAdminOpen, setSupportAdminOpen, supportAdminSelectedId,
    setSupportAdminSelectedId, setSupportAdminReplyDraft, supportAdminUnread,
    supportAdminView, setSupportAdminView, supportAdminTickets,
    supportAdminReplyDraft, supportAdminSending,
  } = supportState;

  return buildAppModalProps({
    promotion: {
      promoPostOpen, setPromoPostOpen, promoPostStep, promoPostCommunity,
      promoPostLoading, startPromoPost: actions.startPromoPost, promoPostChats,
      choosePromoPostChat: actions.choosePromoPostChat, promoPostText, setPromoPostText,
      promoPostChatId, promoPostPublishing, publishPromoPost: actions.publishPromoPost,
      promoPostResult, promotionOpen, setPromotionOpen, initData,
      promotionCommunityId, setPromotionCommunityId, myCommunities: view.myCommunities,
      promotionDuration, setPromotionDuration, promotionPurchasing,
      startPromotionPurchase: actions.startPromotionPurchase,
    },
    communityEdit: {
      editingPublication, editDraft, setEditingPublication, editSubmitting,
      submitCommunityEdit: actions.submitCommunityEdit, adminEditReason,
      setAdminEditReason, categories: coreState.categories, setEditDraft,
      notify: actions.notify, editImagePreview, avatarUrl: view.avatarUrl,
      setEditImageFile, setEditImagePreview,
    },
    moderation: {
      selectedQueueItem, setSelectedQueueItem, CFG: config.CFG,
      canModerate: config.canModerate, reportReviewComment, setReportReviewComment,
      setReportActionItem, setReportActionChoice, setReportActionReason,
      openTelegram: actions.openTelegram, openTelegramUser: actions.openTelegramUser,
      categoryLabel: view.categoryLabel, moderateEdit: actions.moderateEdit,
      moderate: actions.moderate, setRejecting, setRejectReason,
      resolveCommunityReport: actions.resolveCommunityReport, reportOpen, details,
      setReportOpen, reportSubmitting, reportMode,
      startOwnerCommunityRequest: actions.startOwnerCommunityRequest, setReportMode,
      REPORT_CATEGORIES: config.REPORT_CATEGORIES, reportCategory, setReportCategory,
      reportReason, setReportReason, submitCommunityReport: actions.submitCommunityReport,
      rejecting, rejectReason, reportActionItem, reportActionChoice, reportActionReason,
      communityAction, communityActionSaving, setCommunityAction,
      communityActionReason, setCommunityActionReason,
      submitCommunityAction: actions.submitCommunityAction,
    },
    support: {
      supportAdminOpen, setSupportAdminOpen, supportAdminSelectedId,
      setSupportAdminSelectedId, setSupportAdminReplyDraft, supportAdminUnread,
      loadAdmin: actions.loadAdmin, notify: actions.notify, supportAdminView,
      setSupportAdminView, supportAdminTickets,
      openAdminSupportTicket: actions.openAdminSupportTicket,
      supportStatusLabel: view.supportStatusLabel,
      supportCategoryLabel: view.supportCategoryLabel,
      canManage: config.canManage,
      replyAdminSupportTicket: actions.replyAdminSupportTicket,
      supportAdminReplyDraft, supportAdminSending,
      setAdminSupportStatus: actions.setAdminSupportStatus,
    },
  });
}
