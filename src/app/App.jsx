import { useMemo } from 'react';
import HolidayEffects from '../components/common/HolidayEffects.jsx';
import { CFG, supabase, tg } from '../services/supabase/client.js';
import { STAFF, REPORT_CATEGORIES } from '../config/appConfig.js';
import { fmt, parseTelegramLink } from '../utils/telegram.js';
import { SubscriptionGate } from '../components/common/AppOverlays.jsx';
import useAppCoreState from '../features/app/useAppCoreState.js';
import useAppWorkflowState from '../features/app/useAppWorkflowState.js';
import useAppSupportState from '../features/app/useAppSupportState.js';
import useAppViewFeatures from '../features/app/useAppViewFeatures.js';
import { buildAppScreenProps } from '../features/app/appScreenProps.js';
import { buildAppModalLayerProps } from '../features/app/appModalProps.js';
import useAppRuntimeServices from '../features/app/useAppRuntimeServices.js';
import useAppPostViewServices from '../features/app/useAppPostViewServices.js';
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
  // Состояние сгруппировано по базовым данным, пользовательским сценариям и поддержке.
  const coreState = useAppCoreState();
  const {
    tab, setTab, showCatalogTopButton, searchOpen, setSearchOpen,
    mobileMenu, setMobileMenu, categories, communities, media, query,
    setQuery, setCategory, setSort, activePromotions, me, subscription,
    loading, loaderAnimationDone, refreshing, error, toast,
  } = coreState;
  const workflowState = useAppWorkflowState();
  const {
    surpriseState, setSurpriseState, surpriseWindowRef, surpriseWinnerRef,
    surprisePopupRef, setSelectedQueueItem, setReportActionItem, setCommunityAction,
  } = workflowState;
  const supportState = useAppSupportState();
  const initData = tg?.initData || '';
  const telegramUser = tg?.initDataUnsafe?.user || null;
  const isStaff = STAFF.includes(me?.role);
  const canModerate = ['master_admin', 'admin', 'moderator'].includes(me?.role);
  const canManage = ['master_admin', 'admin', 'moderator'].includes(me?.role);
  const votedIds = useMemo(() => new Set((me?.voted || []).map(Number)), [me]);
  const favoriteIds = useMemo(() => new Set((me?.favs || []).map(Number)), [me]);
  const unreadNotes = me?.notes || [];
  const unreadNoteCount = unreadNotes.filter((note) => !note.read_at).length;

  const { notify, api } = useAppRuntimeServices({
    tg, initData, coreState, workflowState, supportState,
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

  const { openTelegram, openTelegramUser } = useAppPostViewServices({
    api, initData, tg, notify, tab, unreadNoteCount, coreState, subscription, me,
  });

  const featureActions = useAppFeatureActions({
    coreState, workflowState, supportState, api, notify, initData, tg, supabase,
    votedIds, favoriteIds, isStaff,
  });
  const {
    loadPublic, openHome, openCategories, loadPromotionAdmin,
    startPromotionPurchase, createAdminPromotion, openPromotionAdminDetail,
    confirmPromotionAdminAction, openPromoPostForCommunity, startPromoPost,
    choosePromoPostChat, publishPromoPost, loadAdmin, loadSupportTickets, refresh,
    openEditPublication, submitCommunityEdit, changeVote, openCommunity,
    loadConnectedCommunities, selectConnectedCommunity, fetchTelegramInfo,
    submitCommunity, moderate, startOwnerCommunityRequest, submitCommunityReport,
    resolveCommunityReport, moderateEdit, adminDelete, adminFreeze, adminRestore,
    adminPurge, submitCommunityAction, openAdminCommunity, openPublication,
    filteredAdminItems, adminCommunityCounts, loadStaff, searchStaff, changeStaffRole,
    supportActions, deleteAllNotes, supportStatusLabel, supportCategoryLabel, submitSuggestion,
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
          notify, api, submitSuggestion, loadPromotionAdmin, createAdminPromotion, openPromotionAdminDetail,
          confirmPromotionAdminAction, searchStaff, changeStaffRole, loadStaff,
          moderateEdit, moderate, adminCommunityCounts, filteredAdminItems,
          openAdminCommunity, adminFreeze, adminRestore, adminDelete, adminPurge,
          loadPublic, openCommunity, openTelegram, changeVote, startSurprise,
          loadConnectedCommunities, selectConnectedCommunity, fetchTelegramInfo,
          submitCommunity, loadAdmin, openPublication, openPromoPostForCommunity,
          openEditPublication, deleteAllNotes, supportActions, loadSupportTickets,
        },
      })}
    />
  ) : (
    <SubscriptionGate
      onCheck={() => refresh(true)}
      checking={refreshing}
      reason={subscription?.reason}
      error={error}
    />
  );

  return (
    <div className="app-shell">
      <HolidayEffects />
      <AppHeader
        openHome={openHome}
        searchOpen={searchOpen}
        setSearchOpen={setSearchOpen}
        query={query}
        setQuery={setQuery}
        tab={tab}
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
            openAdminSupportTicket: supportActions.openAdminSupportTicket,
            replyAdminSupportTicket: supportActions.replyAdminSupportTicket,
            setAdminSupportStatus: supportActions.setAdminSupportStatus,
          },
        })}
      />
    </div>
  );
}
