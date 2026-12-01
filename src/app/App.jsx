import { useMemo, useState } from 'react';
import { ArrowUp, LoaderCircle, RefreshCw } from 'lucide-react';
import { CFG, supabase, tg } from '../services/supabase/client.js';
import { STAFF, REPORT_CATEGORIES } from '../config/appConfig.js';
import { fmt, parseTelegramLink } from '../utils/telegram.js';
import { BootLoader, Metric, SubscriptionGate } from '../components/common/AppOverlays.jsx';
import PageHeaderComponent from '../components/common/PageHeader.jsx';
import CommunityCard from '../features/communities/components/CommunityCard.jsx';
import useCommunityActions from '../features/communities/hooks/useCommunityActions.js';
import useCommunityPresentation from '../features/communities/hooks/useCommunityPresentation.js';
import HomePage from '../features/home/HomePage.jsx';
import CatalogPage from '../features/catalog/CatalogPage.jsx';
import useCatalogData from '../features/catalog/useCatalogData.js';
import useCatalogViewData from '../features/catalog/useCatalogViewData.js';
import RatingPage from '../features/rating/RatingPage.jsx';
import PublicationAnalyticsPage from '../features/profile/PublicationAnalyticsPage.jsx';
import ProfilePage from '../features/profile/ProfilePage.jsx';
import useSupportState from '../features/support/useSupportState.js';
import useSupportActions from '../features/support/useSupportActions.js';
import SupportPage from '../features/support/SupportPage.jsx';
import NotificationsPage from '../features/notifications/NotificationsPage.jsx';
import AddCommunityPage from '../features/communities/AddCommunityPage.jsx';
import AdminPage from '../features/admin/AdminPage.jsx';
import useAdminCommunityData from '../features/admin/useAdminCommunityData.js';
import useAddCommunityFlow from '../features/communities/hooks/useAddCommunityFlow.js';
import usePromoPostActions from '../features/promotions/usePromoPostActions.js';
import useModerationActions from '../features/moderation/useModerationActions.js';
import usePromotionManagement from '../features/promotions/usePromotionManagement.js';
import useStaffManagement from '../features/admin/useStaffManagement.js';
import useCommunityEditFlow from '../features/communities/hooks/useCommunityEditFlow.js';
import useAppNavigation from '../features/navigation/useAppNavigation.js';
import useNotificationSync from '../features/notifications/useNotificationSync.js';
import useTelegramActions from '../features/telegram/useTelegramActions.js';
import useCommunityAdminActions from '../features/admin/useCommunityAdminActions.js';
import useSectionNavigation from '../features/navigation/useSectionNavigation.js';
import useNotificationActions from '../features/notifications/useNotificationActions.js';
import useAppRefresh from '../features/app/useAppRefresh.js';
import useAppLifecycle from '../features/app/useAppLifecycle.js';
import useAppDataLoaders from '../features/app/useAppDataLoaders.js';
import useSurpriseDiscovery from '../features/home/useSurpriseDiscovery.js';
import usePromotionState from '../features/promotions/usePromotionState.js';
import useCommunityFormState from '../features/communities/hooks/useCommunityFormState.js';
import useAdminWorkspaceState from '../features/admin/useAdminWorkspaceState.js';
import usePromoPostState from '../features/promotions/usePromoPostState.js';
import usePublicationState from '../features/profile/usePublicationState.js';
import useReportState from '../features/moderation/useReportState.js';
import useCatalogState from '../features/catalog/useCatalogState.js';
import useAccountState from '../features/app/useAccountState.js';
import useAppNavigationState from '../features/navigation/useAppNavigationState.js';
import useToast from '../features/notifications/useToast.js';
import useApiClient from '../services/useApiClient.js';
import useAppReload from '../features/app/useAppReload.js';
import useCommunityDetailsState from '../features/communities/hooks/useCommunityDetailsState.js';
import useSurpriseState from '../features/home/useSurpriseState.js';
import useTransientUiState from '../features/app/useTransientUiState.js';
import AppHeader from '../features/app/AppHeader.jsx';
import AppBottomNavigation from '../features/navigation/AppBottomNavigation.jsx';
import AppModalLayer from '../features/app/AppModalLayer.jsx';

/**
 * Корневой координатор Bendor-X.
 *
 * Здесь связываются состояние приложения, загрузка данных и пользовательские действия.
 * Повторно используемые компоненты и основные страницы вынесены в src/components и src/features.
 * Новые крупные сценарии следует оформлять отдельными hooks или feature-модулями.
 */

export default function App() {
  // ── 1. Состояние приложения и навигация ───────────────────────────────
  const {
    tab, setTab, homeExitArmed, setHomeExitArmed, showCatalogTopButton,
    searchOpen, setSearchOpen, mobileMenu, setMobileMenu,
    profilePage, setProfilePage,
  } = useAppNavigationState();
  const {
    categories, setCategories, communities, setCommunities,
    leaderboard, setLeaderboard, leaderboardMetric, setLeaderboardMetric,
    leaderboardPeriod, setLeaderboardPeriod, leaderboardLoading, setLeaderboardLoading,
    media, setMedia, query, setQuery, category, setCategory, sort, setSort,
  } = useCatalogState();
  const {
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
  } = usePromotionState();
  const {
    me, setMe, subscription, setSubscription, loading, setLoading,
    loaderAnimationDone, refreshing, setRefreshing, error, setError, toast, setToast,
  } = useAccountState();

  const { details, setDetails } = useCommunityDetailsState();
  const {
    reportOpen, setReportOpen, reportMode, setReportMode,
    reportCategory, setReportCategory, reportReason, setReportReason,
    reportSubmitting, setReportSubmitting,
  } = useReportState();
  const {
    selectedPublication, setSelectedPublication, publicationStats, setPublicationStats,
    publicationStatsLoading, setPublicationStatsLoading, editingPublication, setEditingPublication,
    editDraft, setEditDraft, editImageFile, setEditImageFile,
    editImagePreview, setEditImagePreview, editSubmitting, setEditSubmitting,
  } = usePublicationState();

  const {
    add, setAdd, connectedCommunities, setConnectedCommunities,
    connectedCommunitiesOpen, setConnectedCommunitiesOpen, connectedCommunitiesLoading, setConnectedCommunitiesLoading,
    privateCommunityChatId, setPrivateCommunityChatId, connectedCommunityChatId, setConnectedCommunityChatId,
    addCategoriesOpen, setAddCategoriesOpen, showThemePicker, setShowThemePicker,
    imageFile, setImageFile, imagePreview, setImagePreview, submitting, setSubmitting,
    fetchingTelegramInfo, setFetchingTelegramInfo, telegramInfoLoaded, setTelegramInfoLoaded,
    telegramAvatarLoaded, setTelegramAvatarLoaded, telegramPreviewRequestRef,
  } = useCommunityFormState();

  const {
    promoPostCommunity, setPromoPostCommunity, promoPostOpen, setPromoPostOpen,
    promoPostStep, setPromoPostStep, promoPostChats, setPromoPostChats,
    promoPostChatId, setPromoPostChatId, promoPostText, setPromoPostText,
    promoPostLoading, setPromoPostLoading, promoPostPublishing, setPromoPostPublishing,
    promoPostResult, setPromoPostResult,
  } = usePromoPostState();

  const {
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
  } = useAdminWorkspaceState();

  const {
    surpriseState, setSurpriseState,
    surpriseWindowRef, surpriseWinnerRef, surprisePopupRef,
  } = useSurpriseState();
  const {
    voteNoticeIds, setVoteNoticeIds, notesDeleting, setNotesDeleting,
  } = useTransientUiState();
  const supportState = useSupportState();
  const {
    supportTickets, setSupportTickets,
    supportUnread, setSupportUnread,
    supportAdminUnread, setSupportAdminUnread,
    supportLoading, setSupportLoading,
    supportCreateOpen, setSupportCreateOpen,
    supportSubject, setSupportSubject,
    supportCategory, setSupportCategory,
    supportMessage, setSupportMessage,
    supportReplyDraft, setSupportReplyDraft,
    supportSelectedTicketId, setSupportSelectedTicketId,
    supportSending, setSupportSending,
    supportAdminTickets, setSupportAdminTickets,
    supportAdminSelectedId, setSupportAdminSelectedId,
    supportAdminOpen, setSupportAdminOpen,
    supportAdminView, setSupportAdminView,
    supportAdminReplyDraft, setSupportAdminReplyDraft,
    supportAdminSending, setSupportAdminSending,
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

  const notify = useToast(setToast);

  useAppNavigation({
    tg,
    notify,
    state: {
      supportAdminSelectedId, setSupportAdminSelectedId, supportAdminReplyDraft, setSupportAdminReplyDraft,
      supportAdminOpen, setSupportAdminOpen, supportSelectedTicketId, setSupportSelectedTicketId,
      supportReplyDraft, setSupportReplyDraft, supportCreateOpen, setSupportCreateOpen,
      reportOpen, setReportOpen, details, setDetails, promotionOpen, setPromotionOpen,
      promoPostOpen, setPromoPostOpen, editingPublication, setEditingPublication, editSubmitting,
      selectedQueueItem, setSelectedQueueItem, selectedPublication, setSelectedPublication,
      rejecting, setRejecting, reportActionItem, setReportActionItem, communityAction,
      setCommunityAction, communityActionSaving, connectedCommunitiesOpen, setConnectedCommunitiesOpen,
      addCategoriesOpen, setAddCategoriesOpen, showThemePicker, setShowThemePicker,
      searchOpen, setSearchOpen, mobileMenu, setMobileMenu, profilePage, setProfilePage,
      tab, setTab, homeExitArmed, setHomeExitArmed,
    },
  });

  const api = useApiClient(initData);

  useNotificationSync({
    tab, initData, unreadNoteCount, api, notify, setMe, subscription, me,
  });

  const { openExternalSite, openTelegram, openCommunityTelegram, openTelegramUser } = useTelegramActions({
    api, initData, tg, notify,
  });

  const { loadPublic, loadLeaderboard } = useCatalogData({
    supabase,
    query,
    category,
    sort,
    leaderboardMetric,
    leaderboardPeriod,
    setCategories,
    setCommunities,
    setMedia,
    setLeaderboard,
    setLeaderboardLoading,
  });

  const { openHome, openCategories } = useSectionNavigation({
    tab, query, loadPublic, notify, setTab, setQuery, setCategory, setSort,
  });

  const {
    loadPromotions, loadPromotionAdmin, removePromotion, fetchPromotionTelegramInfo,
    startPromotionPurchase, createAdminPromotion, openPromotionAdminDetail,
    updateAdminPromotion, confirmPromotionAdminAction,
  } = usePromotionManagement({
    api, notify, initData, me, tg, supabase,
    promotionTelegramLink, promotionCommunityId, promotionDuration,
    promotionAdminCommunityId, promotionAdminDuration, promotionAdminAllowReplacement,
    promotionAdminSelected, promotionAdminDayDelta, promotionAdminForeverDraft,
    promotionAdminFiniteDays, promotionAdminConfirm, promotionAdminConfirming,
    setActivePromotions, setPromotionAdminRows, setPromotionAdminSelected,
    setPromotionAdminConfirm, setPromotionPreviewLoading, setPromotionPreview,
    setPromotionAvatarPath, setPromotionCommunityId, setPromotionPreviewMessage,
    setPromotionPurchasing, setPromotionOpen, setPromotionAdminSaving,
    setPromotionAdminCommunityId, setPromotionAdminAllowReplacement,
    setPromotionAdminDayDelta, setPromotionAdminForeverDraft, setPromotionAdminFiniteDays,
    setPromotionAdminConfirming,
  });

  const { loadMe, loadAdmin, loadSupportTickets } = useAppDataLoaders({
    api, initData, me, canManage, loadPromotionAdmin,
    setMe, setSupportTickets, setSupportUnread,
    setQueue, setStats, setAdminItems, setSupportAdminTickets,
    setSupportAdminUnread, setSupportLoading,
  });

  // ── 7. Техническая поддержка ────────────────────────────────────────
  const supportActions = useSupportActions({
    api,
    notify,
    initData,
    isStaff,
    loadSupportTickets,
    loadAdmin,
    state: supportState,
  });
  const {
    openSupportTicket,
    openAdminSupportTicket,
    createSupportTicket,
    replySupportTicket,
    replyAdminSupportTicket,
    setAdminSupportStatus,
  } = supportActions;
  
  const { loadStaff, searchStaff, changeStaffRole } = useStaffManagement({
    api, notify, initData, me, staffQuery, setStaffResult, setStaffMembers,
    setStaffLoading, setStaffSaving, loadMe,
  });


  const refresh = useAppRefresh({
    api, initData, loadPublic, loadMe, loadPromotions,
    setRefreshing, setLoading, setError, setSubscription, setMe,
  });

  useAppLifecycle({
    tg, refresh, initData, loadPromotions, details, setDetails, tab,
    loadAdmin, isStaff, me, loadStaff, loadLeaderboard, notify, loadSupportTickets,
  });

  // ── 10. Действия пользователя и работа с сообществами ────────────────
  const reloadEverything = useAppReload({ loadPublic, initData, loadMe, isStaff, loadAdmin });

  const { openAdminEdit, openEditPublication, uploadEditAvatar, submitCommunityEdit } = useCommunityEditFlow({
    api, notify, supabase, editingPublication, editDraft, editImageFile, adminEditReason,
    selectedPublication, setEditingPublication, setEditDraft, setEditImageFile,
    setEditImagePreview, setEditSubmitting, setAdminEditReason, setDetails,
    setSelectedPublication, reloadEverything,
  });


  const { changeVote, changeFavorite, openCommunity } = useCommunityActions({
    api,
    initData,
    votedIds,
    favoriteIds,
    setMe,
    setVoteNoticeIds,
    setDetails,
    notify,
    reloadEverything,
    loadMe,
  });
  
  const {
    loadConnectedCommunities, selectConnectedCommunity, fetchTelegramInfo, submitCommunity,
  } = useAddCommunityFlow({
    api, notify, supabase, add, setAdd, imageFile, setImageFile, setImagePreview,
    privateCommunityChatId, setPrivateCommunityChatId, connectedCommunityChatId,
    setConnectedCommunityChatId, setAddCategoriesOpen, setSubmitting, reloadEverything,
    setTab, setPromoPostCommunity, setPromoPostChats, setPromoPostChatId,
    setPromoPostText, setPromoPostResult, setPromoPostStep, setPromoPostOpen,
    telegramPreviewRequestRef, setFetchingTelegramInfo, setTelegramInfoLoaded,
    setTelegramAvatarLoaded, setConnectedCommunitiesLoading, setConnectedCommunitiesOpen,
    setConnectedCommunities,
  });

  const {
    openPromoPostForCommunity, startPromoPost, choosePromoPostChat, publishPromoPost,
  } = usePromoPostActions({
    api, notify, promoPostCommunity, setPromoPostChats, setPromoPostChatId,
    setPromoPostText, setPromoPostStep, setPromoPostLoading, setPromoPostPublishing,
    setPromoPostResult, setPromoPostOpen, setPromoPostCommunity,
  });

  const {
    moderate, openCommunityReport, startOwnerCommunityRequest, submitCommunityReport,
    resolveCommunityReport, moderateEdit, openCommunityAction, adminDelete, adminFreeze,
    adminRestore, adminPurge, submitCommunityAction,
  } = useModerationActions({
    api, notify, reloadEverything, setRejecting, setRejectReason, setSelectedQueueItem,
    details, setDetails, setReportCategory, setReportReason, setReportMode, setReportOpen,
    setSupportSelectedTicketId, setSupportCategory, setSupportSubject, setSupportMessage,
    setSupportCreateOpen, setTab, reportSubmitting, setReportSubmitting, reportCategory,
    reportReason, reportReviewComment, setReportReviewComment, setReportActionItem,
    setReportActionReason, communityAction, communityActionReason, setCommunityAction,
    setCommunityActionReason, setCommunityActionSaving,
  });

  // ── 11. Административные операции над сообществами ──────────────────
  // ── 12. Интеграция с Telegram и публикации ──────────────────────────
  const { openAdminCommunity, setAdminOwnerVerified, openPublication } = useCommunityAdminActions({
    api, notify, me, ownerVerifiedSaving, setOwnerVerifiedSaving,
    setDetails, setAdminInsights, setAdminInsightsLoading, setAdminItems,
    setSelectedPublication, setPublicationStats, setPublicationStatsLoading, setTab,
  });

  const { filteredAdminItems, adminCommunityCounts } = useAdminCommunityData(adminItems, adminCommunityTab, adminCommunityQuery);

  const {
    homeCommunities, activePromotedCommunities, promotionSlides,
    paidPromotionCount, surpriseCommunities,
  } = useCatalogViewData({ communities, activePromotions });

  const { startSurprise } = useSurpriseDiscovery({
    surpriseCommunities, surpriseState, setSurpriseState,
    surpriseWindowRef, surpriseWinnerRef, surprisePopupRef,
    tg, initData, api, notify,
  });
  const {
    favCommunities,
    votedCommunities,
    myCommunities,
    categoryLabel,
    categoryNames,
    categoryCountLabel,
    avatarUrl,
  } = useCommunityPresentation({
    categories,
    communities,
    media,
    me,
    favoriteIds,
    votedIds,
    storageUrl: CFG.url,
  });

  const communityCardProps = { avatarUrl, categoryNames, openCommunity, openTelegram, changeVote, voteNoticeIds, votedIds };
  // ── 15. Общие компоненты и подготовка экранов ────────────────────────
  const PageHeader = (props) => <PageHeaderComponent {...props} tab={tab} setTab={setTab} />;

  // ── 17. Страницы приложения ─────────────────────────────────────────
  const renderHome = () => (
    <HomePage
      promotionSlides={promotionSlides}
      renderCommunityCard={(item) => <CommunityCard {...communityCardProps} item={item} featured />}
      onOpenPromotion={() => setPromotionOpen(true)}
      surpriseState={surpriseState}
      startSurprise={startSurprise}
      surpriseWindowRef={surpriseWindowRef}
      surpriseWinnerRef={surpriseWinnerRef}
      avatarUrl={avatarUrl}
      query={query}
      onClearSearch={() => {
        setQuery('');
        loadPublic({ query: '', category: 'all', sort: 'top' }).catch(err => notify(err.message));
      }}
      homeCommunities={homeCommunities}
      communityCardProps={communityCardProps}
    />
  );

  const selectCatalogCategory = (nextCategory) => {
    setCategory(nextCategory);
    loadPublic({ query, category: nextCategory, sort: 'top' }).catch(err => notify(err.message));
    window.requestAnimationFrame(() => {
      document.getElementById('catalog-results')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const renderCatalog = () => (
    <CatalogPage
      PageHeader={PageHeader}
      categories={categories}
      categoryCountLabel={categoryCountLabel}
      category={category}
      onSelectCategory={selectCatalogCategory}
      filteredCategories={filteredCategories}
      categoryLabel={categoryLabel}
      query={query}
      onQueryChange={setQuery}
      onSearchSubmit={(nextQuery) => loadPublic({ query: nextQuery, category, sort: 'top' }).catch(err => notify(err.message))}
      onSearchClick={() => loadPublic({ query, category, sort: 'top' }).catch(err => notify(err.message))}
      filtered={filtered}
      communityCardProps={communityCardProps}
    />
  );

  // Экран добавления сообщества.
  const renderAdd = () => (
    <AddCommunityPage
      PageHeader={PageHeader}
      initData={initData}
      add={add}
      setAdd={setAdd}
      categories={categories}
      addCategoriesOpen={addCategoriesOpen}
      setAddCategoriesOpen={setAddCategoriesOpen}
      connectedCommunities={connectedCommunities}
      connectedCommunitiesOpen={connectedCommunitiesOpen}
      setConnectedCommunitiesOpen={setConnectedCommunitiesOpen}
      connectedCommunitiesLoading={connectedCommunitiesLoading}
      loadConnectedCommunities={loadConnectedCommunities}
      selectConnectedCommunity={selectConnectedCommunity}
      privateCommunityChatId={privateCommunityChatId}
      setConnectedCommunityChatId={setConnectedCommunityChatId}
      fetchingTelegramInfo={fetchingTelegramInfo}
      setFetchingTelegramInfo={setFetchingTelegramInfo}
      telegramInfoLoaded={telegramInfoLoaded}
      setTelegramInfoLoaded={setTelegramInfoLoaded}
      telegramAvatarLoaded={telegramAvatarLoaded}
      setTelegramAvatarLoaded={setTelegramAvatarLoaded}
      telegramPreviewRequestRef={telegramPreviewRequestRef}
      fetchTelegramInfo={fetchTelegramInfo}
      parseTelegramLink={parseTelegramLink}
      imagePreview={imagePreview}
      setImageFile={setImageFile}
      setImagePreview={setImagePreview}
      submitting={submitting}
      submitCommunity={submitCommunity}
      fmt={fmt}
    />
  );

  const renderRating = () => (
    <RatingPage
      PageHeader={PageHeader}
      leaderboardMetric={leaderboardMetric}
      setLeaderboardMetric={setLeaderboardMetric}
      leaderboardPeriod={leaderboardPeriod}
      setLeaderboardPeriod={setLeaderboardPeriod}
      leaderboardLoading={leaderboardLoading}
      leaderboard={leaderboard}
      openCommunity={openCommunity}
      avatarUrl={avatarUrl}
      categoryNames={categoryNames}
    />
  );

  const renderProfilePage = (mode = 'main') => (
    <ProfilePage
      mode={mode}
      PageHeader={PageHeader}
      initData={initData}
      telegramUser={telegramUser}
      me={me}
      myCommunities={myCommunities}
      votedCommunities={votedCommunities}
      favCommunities={favCommunities}
      supportUnread={supportUnread}
      unreadNoteCount={unreadNoteCount}
      isStaff={isStaff}
      setTab={setTab}
      onOpenSupport={() => {
        setSupportSelectedTicketId(null);
        setSupportCreateOpen(false);
        setTab('support');
      }}
      onOpenNotifications={() => setTab('notifications')}
      onOpenAdmin={() => {
        setTab('admin');
        loadAdmin().catch((error) => notify(error.message));
      }}
      onOpenPublication={openPublication}
      communityCardProps={communityCardProps}
    />
  );

  const renderPublicationDetail = () => (
    <PublicationAnalyticsPage
      selectedPublication={selectedPublication}
      publicationStats={publicationStats}
      publicationStatsLoading={publicationStatsLoading}
      initData={initData}
      avatarUrl={avatarUrl}
      setTab={setTab}
      openTelegram={openTelegram}
      openPromoPostForCommunity={openPromoPostForCommunity}
      openEditPublication={openEditPublication}
    />
  );

  // Уведомления, поддержка и административные экраны.
  const { deleteAllNotes, supportStatusLabel, supportCategoryLabel } = useNotificationActions({
    api, loadMe, notify, setNotesDeleting,
  });

  const renderNotifications = () => (
    <NotificationsPage
      PageHeader={PageHeader}
      initData={initData}
      unreadNotes={unreadNotes}
      notesDeleting={notesDeleting}
      deleteAllNotes={deleteAllNotes}
    />
  );

  // Экран технической поддержки.
  const renderSupport = () => (
    <SupportPage
      PageHeader={PageHeader}
      initData={initData}
      supportState={supportState}
      supportActions={supportActions}
      supportStatusLabel={supportStatusLabel}
      supportCategoryLabel={supportCategoryLabel}
      loadSupportTickets={loadSupportTickets}
      notify={notify}
    />
  );

  // Панель управления платформой.
  const renderAdmin = () => <AdminPage {...{ PageHeader, tab, setTab, loadAdmin, notify, initData, isStaff, stats, fmt, setSupportAdminOpen, supportAdminUnread, me, promotionAdminRows, setPromotionAdminOpen, setPromotionAdminAddOpen, loadPromotionAdmin, promotionAdminOpen, promotionAdminAddOpen, promotionAdminCommunityQuery, setPromotionAdminCommunityQuery, adminItems, promotionAdminCommunityId, setPromotionAdminCommunityId, promotionAdminDuration, setPromotionAdminDuration, promotionAdminAllowReplacement, setPromotionAdminAllowReplacement, promotionAdminSaving, createAdminPromotion, promotionAdminSelected, openPromotionAdminDetail, avatarUrl, categoryNames, promotionAdminConfirm, promotionAdminConfirming, setPromotionAdminConfirm, confirmPromotionAdminAction, promotionAdminDayDelta, setPromotionAdminDayDelta, promotionAdminForeverDraft, setPromotionAdminForeverDraft, promotionAdminFiniteDays, setPromotionAdminFiniteDays, staffQuery, setStaffQuery, staffLoading, searchStaff, staffResult, staffSaving, changeStaffRole, staffMembers, loadStaff, queue, setReportReviewComment, setSelectedQueueItem, canModerate, moderateEdit, moderate, setRejecting, setRejectReason, canManage, adminCommunityCounts, adminCommunityTab, setAdminCommunityTab, adminCommunityQuery, setAdminCommunityQuery, filteredAdminItems, openAdminCommunity, adminFreeze, adminRestore, adminDelete, adminPurge }} />;

  const body = tab === 'home' ? renderHome() : tab === 'catalog' ? renderCatalog() : tab === 'add' ? renderAdd() : tab === 'rating' ? renderRating() : tab === 'notifications' ? renderNotifications() : tab === 'support' ? renderSupport() : tab === 'admin' ? renderAdmin() : tab === 'profile-publications' ? renderProfilePage('publications') : tab === 'publication-detail' ? renderPublicationDetail() : tab === 'profile-votes' ? renderProfilePage('votes') : tab === 'profile-favorites' ? renderProfilePage('favorites') : renderProfilePage();
  const appContent = subscription?.subscribed ? body : <SubscriptionGate onCheck={() => refresh(true)} checking={refreshing} reason={subscription?.reason} error={error} />;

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
      <main className="main-content">
        {error && <div className="error-banner"><span>{error}</span><button onClick={()=>refresh()}><RefreshCw size={15}/> Повторить</button></div>}
        {appContent}
        {(loading || !loaderAnimationDone) && <BootLoader />}
      </main>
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
      {tab === 'catalog' && showCatalogTopButton && <button type="button" className="catalog-scroll-top" aria-label="Вернуться к категориям" title="Наверх к категориям" onClick={() => document.querySelector('.categories-picker-head')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}><ArrowUp size={21}/></button>}
      {toast && <div className="toast-message">{toast}</div>}
      {refreshing && <div className="refresh-indicator"><LoaderCircle className="spin" size={15}/> Обновляем данные</div>}
      <AppModalLayer
        promotionProps={{
          promoPostOpen, setPromoPostOpen, promoPostStep, promoPostCommunity,
          promoPostLoading, startPromoPost, promoPostChats, choosePromoPostChat,
          promoPostText, setPromoPostText, promoPostChatId, promoPostPublishing,
          publishPromoPost, promoPostResult, promotionOpen, setPromotionOpen,
          initData, promotionCommunityId, setPromotionCommunityId, myCommunities,
          promotionDuration, setPromotionDuration, promotionPurchasing,
          startPromotionPurchase,
        }}
        communityEditProps={{
          editingPublication, editDraft, setEditingPublication, editSubmitting,
          submitCommunityEdit, adminEditReason, setAdminEditReason, categories,
          setEditDraft, notify, editImagePreview, avatarUrl, setEditImageFile,
          setEditImagePreview,
        }}
        moderationProps={{
          selectedQueueItem, setSelectedQueueItem, CFG, canModerate,
          reportReviewComment, setReportReviewComment, setReportActionItem,
          setReportActionChoice, setReportActionReason, openTelegram,
          openTelegramUser, categoryLabel, moderateEdit, moderate, setRejecting,
          setRejectReason, resolveCommunityReport, reportOpen, details,
          setReportOpen, reportSubmitting, reportMode, startOwnerCommunityRequest,
          setReportMode, REPORT_CATEGORIES, reportCategory, setReportCategory,
          reportReason, setReportReason, submitCommunityReport, rejecting,
          rejectReason, reportActionItem, reportActionChoice, reportActionReason,
          communityAction, communityActionSaving, setCommunityAction,
          communityActionReason, setCommunityActionReason, submitCommunityAction,
        }}
        supportProps={{
          supportAdminOpen, setSupportAdminOpen, supportAdminSelectedId,
          setSupportAdminSelectedId, setSupportAdminReplyDraft, supportAdminUnread,
          loadAdmin, notify, supportAdminView, setSupportAdminView,
          supportAdminTickets, openAdminSupportTicket, supportStatusLabel,
          supportCategoryLabel, canManage, replyAdminSupportTicket,
          supportAdminReplyDraft, supportAdminSending, setAdminSupportStatus,
        }}
      />
      <footer className="footer-note">Bendor-X · Каталог Telegram-сообществ</footer>
    </div>
  );
}
