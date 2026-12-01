import { useMemo } from 'react';
import { CFG, supabase, tg } from '../services/supabase/client.js';
import { STAFF, REPORT_CATEGORIES } from '../config/appConfig.js';
import { fmt, parseTelegramLink } from '../utils/telegram.js';
import { SubscriptionGate } from '../components/common/AppOverlays.jsx';
import useAppCoreState from '../features/app/useAppCoreState.js';
import useAppWorkflowState from '../features/app/useAppWorkflowState.js';
import useAppSupportState from '../features/app/useAppSupportState.js';
import useAppViewFeatures from '../features/app/useAppViewFeatures.js';
import { buildAppScreenProps, buildAppModalLayerProps } from '../features/app/appViewProps.js';
import useAppRuntimeServices from '../features/app/useAppRuntimeServices.js';
import useAppFeatureActions from '../features/app/useAppFeatureActions.js';
import AppHeader from '../features/app/AppHeader.jsx';
import AppBottomNavigation from '../features/navigation/AppBottomNavigation.jsx';
import AppModalLayer from '../features/app/AppModalLayer.jsx';
import AppScreenRenderer from '../features/app/AppScreenRenderer.jsx';
import AppMainContent from '../features/app/AppMainContent.jsx';
import AppStatusOverlays from '../features/app/AppStatusOverlays.jsx';

/**
 * Корневой координатор Bendor-X.
 *
 * Здесь связываются состояние приложения, загрузка данных и пользовательские действия.
 * Повторно используемые компоненты и основные страницы вынесены в src/components и src/features.
 * Новые крупные сценарии следует оформлять отдельными hooks или feature-модулями.
 */

export default function App() {
  // Состояние приложения сгруппировано по крупным функциональным областям.
  const coreState = useAppCoreState();
  const {
    tab, setTab, homeExitArmed, setHomeExitArmed, showCatalogTopButton,
    searchOpen, setSearchOpen, mobileMenu, setMobileMenu,
    profilePage, setProfilePage,
    categories, setCategories, communities, setCommunities,
    leaderboard, setLeaderboard, leaderboardMetric, setLeaderboardMetric,
    leaderboardPeriod, setLeaderboardPeriod, leaderboardLoading, setLeaderboardLoading,
    media, setMedia, query, setQuery, category, setCategory, sort, setSort,
    promotionOpen, setPromotionOpen, promotionCommunityId, setPromotionCommunityId,
    promotionTelegramLink, setPromotionTelegramLink, promotionPreview, setPromotionPreview,
    promotionAvatarPath, setPromotionAvatarPath, promotionPreviewLoading, setPromotionPreviewLoading,
    promotionPreviewMessage, setPromotionPreviewMessage, promotionDuration, setPromotionDuration,
    promotionPurchasing, setPromotionPurchasing, activePromotions, setActivePromotions,
    promotionAdminRows, setPromotionAdminRows, promotionAdminCommunityId, setPromotionAdminCommunityId,
    promotionAdminCommunityQuery, setPromotionAdminCommunityQuery, promotionAdminDuration, setPromotionAdminDuration,
    promotionAdminAllowReplacement, setPromotionAdminAllowReplacement, promotionAdminSaving, setPromotionAdminSaving,
    promotionAdminSelected, setPromotionAdminSelected, promotionAdminDayDelta, setPromotionAdminDayDelta,
    promotionAdminForeverDraft, setPromotionAdminForeverDraft, promotionAdminFiniteDays, setPromotionAdminFiniteDays,
    promotionAdminConfirm, setPromotionAdminConfirm, promotionAdminConfirming, setPromotionAdminConfirming,
    promotionAdminOpen, setPromotionAdminOpen, promotionAdminAddOpen, setPromotionAdminAddOpen,
    me, setMe, subscription, setSubscription, loading, setLoading,
    loaderAnimationDone, refreshing, setRefreshing, error, setError, toast, setToast,
    details, setDetails,
    reportOpen, setReportOpen, reportMode, setReportMode,
    reportCategory, setReportCategory, reportReason, setReportReason,
    reportSubmitting, setReportSubmitting,
    selectedPublication, setSelectedPublication, publicationStats, setPublicationStats,
    publicationStatsLoading, setPublicationStatsLoading, editingPublication, setEditingPublication,
    editDraft, setEditDraft, editImageFile, setEditImageFile,
    editImagePreview, setEditImagePreview, editSubmitting, setEditSubmitting,
  } = coreState;
  const workflowState = useAppWorkflowState();
  const {
    add, setAdd, connectedCommunities, setConnectedCommunities,
    connectedCommunitiesOpen, setConnectedCommunitiesOpen, connectedCommunitiesLoading, setConnectedCommunitiesLoading,
    privateCommunityChatId, setPrivateCommunityChatId, connectedCommunityChatId, setConnectedCommunityChatId,
    addCategoriesOpen, setAddCategoriesOpen, showThemePicker, setShowThemePicker,
    imageFile, setImageFile, imagePreview, setImagePreview, submitting, setSubmitting,
    fetchingTelegramInfo, setFetchingTelegramInfo, telegramInfoLoaded, setTelegramInfoLoaded,
    telegramAvatarLoaded, setTelegramAvatarLoaded, telegramPreviewRequestRef,
    promoPostCommunity, setPromoPostCommunity, promoPostOpen, setPromoPostOpen,
    promoPostStep, setPromoPostStep, promoPostChats, setPromoPostChats,
    promoPostChatId, setPromoPostChatId, promoPostText, setPromoPostText,
    promoPostLoading, setPromoPostLoading, promoPostPublishing, setPromoPostPublishing,
    promoPostResult, setPromoPostResult,
    queue, setQueue, selectedQueueItem, setSelectedQueueItem, stats, setStats, adminItems, setAdminItems,
    ownerVerifiedSaving, setOwnerVerifiedSaving, adminCommunityTab, setAdminCommunityTab,
    adminCommunityQuery, setAdminCommunityQuery, staffQuery, setStaffQuery, staffResult, setStaffResult,
    staffMembers, setStaffMembers, staffLoading, setStaffLoading, staffSaving, setStaffSaving,
    rejecting, setRejecting, rejectReason, setRejectReason, reportReviewComment, setReportReviewComment,
    reportActionItem, setReportActionItem, reportActionChoice, setReportActionChoice,
    reportActionReason, setReportActionReason, communityAction, setCommunityAction,
    communityActionReason, setCommunityActionReason, communityActionSaving, setCommunityActionSaving,
    adminInsights, setAdminInsights, adminInsightsLoading, setAdminInsightsLoading,
    adminEditReason, setAdminEditReason,
    surpriseState, setSurpriseState,
    surpriseWindowRef, surpriseWinnerRef, surprisePopupRef,
    voteNoticeIds, setVoteNoticeIds, notesDeleting, setNotesDeleting,
  } = workflowState;
  const supportState = useAppSupportState();
  const {
    supportTickets, setSupportTickets, supportUnread, setSupportUnread,
    supportCreateOpen, setSupportCreateOpen, supportSubject, setSupportSubject,
    supportCategory, setSupportCategory, supportMessage, setSupportMessage,
    supportReplyDraft, setSupportReplyDraft, supportSelectedTicketId, setSupportSelectedTicketId,
    supportSending, setSupportSending, supportAdminTickets, setSupportAdminTickets,
    supportAdminSelectedId, setSupportAdminSelectedId, supportAdminOpen, setSupportAdminOpen,
    supportAdminView, setSupportAdminView, supportAdminReplyDraft, setSupportAdminReplyDraft,
    supportAdminSending, setSupportAdminSending, supportAdminUnread, setSupportAdminUnread,
    supportLoading, setSupportLoading,
  } = supportState;
  const initData = tg?.initData || '';
  const telegramUser = tg?.initDataUnsafe?.user || null;
  const isStaff = STAFF.includes(me?.role);
  const canModerate = ['master_admin', 'admin', 'moderator'].includes(me?.role);
  const canManage = ['master_admin', 'admin', 'moderator'].includes(me?.role);
  const votedIds = useMemo(() => new Set((me?.voted || []).map(Number)), [me]);
  const favoriteIds = useMemo(() => new Set((me?.favs || []).map(Number)), [me]);
  const unreadNotes = me?.notes || [];
  const unreadNoteCount = unreadNotes.filter((note) => !note.read_at).length;

  const {
    notify, api, openExternalSite, openTelegram, openCommunityTelegram, openTelegramUser,
  } = useAppRuntimeServices({
    tg, initData, coreState, workflowState, supportState,
    tab, unreadNoteCount, subscription, me,
  });

  const {
    promotionSlides, avatarUrl, categoryNames, homeCommunities, categoryCountLabel,
    filteredCategories, categoryLabel, filtered, myCommunities, votedCommunities,
    favCommunities, startSurprise,
  } = useAppViewFeatures({
    categories, communities, media, me, favoriteIds, votedIds, storageUrl: CFG.url,
    activePromotions, surpriseState, setSurpriseState,
    surpriseWindowRef, surpriseWinnerRef, surprisePopupRef,
    tg, initData, api, notify,
  });

  const featureActions = useAppFeatureActions({
    coreState, workflowState, supportState, api, notify, initData, tg, supabase,
    votedIds, favoriteIds, isStaff,
  });
  const {
    loadPublic, loadLeaderboard, openHome, openCategories,
    loadPromotions, loadPromotionAdmin, removePromotion, fetchPromotionTelegramInfo,
    startPromotionPurchase, createAdminPromotion, openPromotionAdminDetail,
    updateAdminPromotion, confirmPromotionAdminAction,
    openPromoPostForCommunity, startPromoPost, choosePromoPostChat, publishPromoPost,
    loadMe, loadAdmin, loadSupportTickets, refresh, reloadEverything,
    openAdminEdit, openEditPublication, uploadEditAvatar, submitCommunityEdit,
    changeVote, changeFavorite, openCommunity, loadConnectedCommunities,
    selectConnectedCommunity, fetchTelegramInfo, submitCommunity,
    moderate, openCommunityReport, startOwnerCommunityRequest, submitCommunityReport,
    resolveCommunityReport, moderateEdit, openCommunityAction, adminDelete, adminFreeze,
    adminRestore, adminPurge, submitCommunityAction, openAdminCommunity,
    setAdminOwnerVerified, openPublication, filteredAdminItems, adminCommunityCounts,
    loadStaff, searchStaff, changeStaffRole,
    supportActions, deleteAllNotes, supportStatusLabel, supportCategoryLabel,
  } = featureActions;

  const appContent = subscription?.subscribed ? (
    <AppScreenRenderer
      {...buildAppScreenProps({
        coreState, workflowState, supportState, initData,
        view: {
          promotionSlides, avatarUrl, categoryNames, homeCommunities, categoryCountLabel,
          filteredCategories, categoryLabel, filtered, myCommunities, votedCommunities,
          favCommunities, supportStatusLabel, supportCategoryLabel,
        },
        config: {
          parseTelegramLink, fmt, telegramUser, unreadNoteCount, isStaff, unreadNotes,
          canModerate, canManage, votedIds,
        },
        actions: {
          notify, loadPromotionAdmin, createAdminPromotion, openPromotionAdminDetail,
          confirmPromotionAdminAction, searchStaff, changeStaffRole, loadStaff,
          moderateEdit, moderate, adminCommunityCounts, filteredAdminItems,
          openAdminCommunity, adminFreeze, adminRestore, adminDelete, adminPurge,
          loadPublic, openCommunity, openTelegram, changeVote, startSurprise,
          loadConnectedCommunities, selectConnectedCommunity, fetchTelegramInfo,
          submitCommunity, loadAdmin, openPublication, openPromoPostForCommunity,
          openEditPublication, deleteAllNotes, supportActions, loadSupportTickets,
        },
      })}
    />  ) : (
    <SubscriptionGate
      onCheck={() => refresh(true)}
      checking={refreshing}
      reason={subscription?.reason}
      error={error}
    />
  );

  return (
    <div className="app-shell">
      <AppHeader
        openHome={openHome}
        searchOpen={searchOpen}
        setSearchOpen={setSearchOpen}
        query={query}
        setQuery={setQuery}
        setTab={setTab}
        setCategory={setCategory}
        setSort={setSort}
        loadPublic={loadPublic}
        notify={notify}
      />
      <AppMainContent
        error={error}
        refresh={refresh}
        appContent={appContent}
        loading={loading}
        loaderAnimationDone={loaderAnimationDone}
      />
      <AppBottomNavigation
        tab={tab}
        mobileMenu={mobileMenu}
        setMobileMenu={setMobileMenu}
        setSelectedQueueItem={setSelectedQueueItem}
        setReportActionItem={setReportActionItem}
        setCommunityAction={setCommunityAction}
        openHome={openHome}
        openCategories={openCategories}
        setTab={setTab}
      />
      <AppStatusOverlays
        tab={tab}
        showCatalogTopButton={showCatalogTopButton}
        toast={toast}
        refreshing={refreshing}
      />
      <AppModalLayer
        {...buildAppModalLayerProps({
          coreState, workflowState, supportState, initData,
          view: {
            myCommunities, avatarUrl, categoryLabel,
            supportStatusLabel, supportCategoryLabel,
          },
          config: { CFG, canModerate, canManage, REPORT_CATEGORIES },
          actions: {
            startPromoPost, choosePromoPostChat, publishPromoPost,
            startPromotionPurchase, submitCommunityEdit, notify,
            openTelegram, openTelegramUser, moderateEdit, moderate,
            resolveCommunityReport, startOwnerCommunityRequest,
            submitCommunityReport, submitCommunityAction, loadAdmin,
            openAdminSupportTicket, replyAdminSupportTicket, setAdminSupportStatus,
          },
        })}
      />    </div>
  );
}
