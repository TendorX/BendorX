import PageHeaderComponent from '../../components/common/PageHeader.jsx';
import CommunityCard from '../communities/components/CommunityCard.jsx';
import HomePage from '../home/HomePage.jsx';
import CatalogPage from '../catalog/CatalogPage.jsx';
import RatingPage from '../rating/RatingPage.jsx';
import PublicationAnalyticsPage from '../profile/PublicationAnalyticsPage.jsx';
import ProfilePage from '../profile/ProfilePage.jsx';
import CategorySubscriptionsPage from '../profile/CategorySubscriptionsPage.jsx';
import SuggestionsPage from '../suggestions/SuggestionsPage.jsx';
import NotificationsPage from '../notifications/NotificationsPage.jsx';
import AddCommunityPage from '../communities/AddCommunityPage.jsx';
import SupportPage from '../support/SupportPage.jsx';
import AdminPage from '../admin/AdminPage.jsx';

export default function AppScreenRenderer({ tab, state, data, actions }) {
  const PageHeader = (props) => (
    <PageHeaderComponent {...props} tab={tab} setTab={actions.setTab} />
  );

  const communityCardProps = {
    avatarUrl: data.avatarUrl,
    categoryNames: data.categoryNames,
    openCommunity: actions.openCommunity,
    openTelegram: actions.openTelegram,
    changeVote: actions.changeVote,
    voteNoticeIds: state.voteNoticeIds,
    votedIds: state.votedIds,
  };

  const selectCatalogCategory = (nextCategory, catalogType = 'communities') => {
    actions.setCategory(nextCategory);
    actions.loadPublic({
      query: state.query,
      category: nextCategory,
      sort: 'top',
      kind: catalogType === 'bots' ? 'bot' : 'community',
    })
      .catch((error) => actions.notify(error.message));
    window.requestAnimationFrame(() => {
      document.getElementById('catalog-results')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const renderHome = () => (
    <HomePage
      promotionSlides={data.promotionSlides}
      renderCommunityCard={(item) => (
        <CommunityCard {...communityCardProps} item={item} featured />
      )}
      onOpenPromotion={() => state.setPromotionOpen(true)}
      surpriseState={state.surpriseState}
      startSurprise={actions.startSurprise}
      surpriseWindowRef={state.surpriseWindowRef}
      surpriseWinnerRef={state.surpriseWinnerRef}
      avatarUrl={data.avatarUrl}
      query={state.query}
      onClearSearch={() => {
        state.setQuery('');
        actions.loadPublic({ query: '', category: 'all', sort: 'top' })
          .catch((error) => actions.notify(error.message));
      }}
      homeCommunities={data.homeCommunities}
      communityCardProps={communityCardProps}
    />
  );

  const renderCatalog = () => (
    <CatalogPage
      PageHeader={PageHeader}
      categories={state.categories}
      catalogTotals={state.catalogTotals}
      catalogType={state.catalogType}
      setCatalogType={state.setCatalogType}
      categoryCountLabel={data.categoryCountLabel}
      category={state.category}
      onSelectCategory={selectCatalogCategory}
      filteredCategories={data.filteredCategories}
      categoryLabel={data.categoryLabel}
      query={state.query}
      onQueryChange={state.setQuery}
      onSearchSubmit={(nextQuery, catalogType = 'communities') => (
        actions.loadPublic({
          query: nextQuery, category: state.category, sort: 'top',
          kind: catalogType === 'bots' ? 'bot' : 'community',
        })
          .catch((error) => actions.notify(error.message))
      )}
      onSearchClick={(catalogType = 'communities') => (
        actions.loadPublic({
          query: state.query, category: state.category, sort: 'top',
          kind: catalogType === 'bots' ? 'bot' : 'community',
        })
          .catch((error) => actions.notify(error.message))
      )}
      filtered={data.filtered}
      communityCardProps={communityCardProps}
    />
  );

  const renderAdd = () => (
    <AddCommunityPage
      PageHeader={PageHeader}
      initData={data.initData}
      add={state.add}
      setAdd={state.setAdd}
      categories={state.categories}
      addCategoriesOpen={state.addCategoriesOpen}
      setAddCategoriesOpen={state.setAddCategoriesOpen}
      connectedCommunities={state.connectedCommunities}
      connectedCommunitiesOpen={state.connectedCommunitiesOpen}
      setConnectedCommunitiesOpen={state.setConnectedCommunitiesOpen}
      connectedCommunitiesLoading={state.connectedCommunitiesLoading}
      loadConnectedCommunities={actions.loadConnectedCommunities}
      selectConnectedCommunity={actions.selectConnectedCommunity}
      privateCommunityChatId={state.privateCommunityChatId}
      setConnectedCommunityChatId={state.setConnectedCommunityChatId}
      fetchingTelegramInfo={state.fetchingTelegramInfo}
      setFetchingTelegramInfo={state.setFetchingTelegramInfo}
      telegramInfoLoaded={state.telegramInfoLoaded}
      setTelegramInfoLoaded={state.setTelegramInfoLoaded}
      telegramAvatarLoaded={state.telegramAvatarLoaded}
      setTelegramAvatarLoaded={state.setTelegramAvatarLoaded}
      telegramPreviewRequestRef={state.telegramPreviewRequestRef}
      fetchTelegramInfo={actions.fetchTelegramInfo}
      parseTelegramLink={data.parseTelegramLink}
      imagePreview={state.imagePreview}
      setImageFile={state.setImageFile}
      setImagePreview={state.setImagePreview}
      submitting={state.submitting}
      submitCommunity={actions.submitCommunity}
      fmt={data.fmt}
    />
  );

  const renderRating = () => (
    <RatingPage
      PageHeader={PageHeader}
      leaderboardKind={state.leaderboardKind}
      setLeaderboardKind={state.setLeaderboardKind}
      leaderboardMetric={state.leaderboardMetric}
      setLeaderboardMetric={state.setLeaderboardMetric}
      leaderboardPeriod={state.leaderboardPeriod}
      setLeaderboardPeriod={state.setLeaderboardPeriod}
      leaderboardLoading={state.leaderboardLoading}
      leaderboard={state.leaderboard}
      openCommunity={actions.openCommunity}
      avatarUrl={data.avatarUrl}
      categoryNames={data.categoryNames}
    />
  );

  const renderProfile = (mode = 'main') => (
    <ProfilePage
      mode={mode}
      PageHeader={PageHeader}
      initData={data.initData}
      telegramUser={data.telegramUser}
      me={state.me}
      myCommunities={data.myCommunities}
      votedCommunities={data.votedCommunities}
      favCommunities={data.favCommunities}
      supportUnread={state.supportUnread}
      unreadNoteCount={data.unreadNoteCount}
      isStaff={data.isStaff}
      setTab={actions.setTab}
      onOpenSupport={() => {
        state.setSupportSelectedTicketId(null);
        state.setSupportCreateOpen(false);
        actions.setTab('support');
      }}
      onOpenNotifications={() => actions.setTab('notifications')}
      onOpenAdmin={() => actions.setTab('admin')}
      onOpenPublication={actions.openPublication}
      communityCardProps={communityCardProps}
    />
  );

  const renderPublicationDetail = () => (
    <PublicationAnalyticsPage
      selectedPublication={state.selectedPublication}
      publicationStats={state.publicationStats}
      publicationStatsLoading={state.publicationStatsLoading}
      initData={data.initData}
      avatarUrl={data.avatarUrl}
      setTab={actions.setTab}
      openTelegram={actions.openTelegram}
      openPromoPostForCommunity={actions.openPromoPostForCommunity}
      openEditPublication={actions.openEditPublication}
    />
  );

  const renderCategorySubscriptions = () => (
    <CategorySubscriptionsPage
      PageHeader={PageHeader}
      initData={data.initData}
      categories={state.categories}
      api={actions.api}
      notify={actions.notify}
    />
  );

  const renderSuggestions = () => (
    <SuggestionsPage
      PageHeader={PageHeader}
      initData={data.initData}
      suggestionDraft={state.suggestionDraft}
      setSuggestionDraft={state.setSuggestionDraft}
      suggestionSending={state.suggestionSending}
      submitSuggestion={actions.submitSuggestion}
    />
  );

  const renderNotifications = () => (
    <NotificationsPage
      PageHeader={PageHeader}
      initData={data.initData}
      unreadNotes={data.unreadNotes}
      notesDeleting={state.notesDeleting}
      deleteAllNotes={actions.deleteAllNotes}
    />
  );

  const renderSupport = () => (
    <SupportPage
      PageHeader={PageHeader}
      initData={data.initData}
      supportState={state.supportState}
      supportActions={actions.supportActions}
      supportStatusLabel={data.supportStatusLabel}
      supportCategoryLabel={data.supportCategoryLabel}
      loadSupportTickets={actions.loadSupportTickets}
      notify={actions.notify}
    />
  );

  const renderAdmin = () => (
    <AdminPage
      {...data.adminProps}
      PageHeader={PageHeader}
      tab={tab}
      setTab={actions.setTab}
      loadAdmin={actions.loadAdmin}
      notify={actions.notify}
      initData={data.initData}
      isStaff={data.isStaff}
      fmt={data.fmt}
      me={state.me}
    />
  );

  if (tab === 'home') return renderHome();
  if (tab === 'catalog') return renderCatalog();
  if (tab === 'add') return renderAdd();
  if (tab === 'rating') return renderRating();
  if (tab === 'notifications') return renderNotifications();
  if (tab === 'category-subscriptions') return renderCategorySubscriptions();
  if (tab === 'suggestions') return renderSuggestions();
  if (tab === 'support') return renderSupport();
  if (tab === 'admin') return renderAdmin();
  if (tab === 'profile-publications') return renderProfile('publications');
  if (tab === 'publication-detail') return renderPublicationDetail();
  if (tab === 'profile-votes') return renderProfile('votes');
  if (tab === 'profile-favorites') return renderProfile('favorites');
  return renderProfile();
}
