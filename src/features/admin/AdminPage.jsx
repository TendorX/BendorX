import { RefreshCw } from 'lucide-react';
import { EmptyState, TelegramGate } from '../../components/common/AppOverlays.jsx';
import AdminStaffSection from './AdminStaffSection.jsx';
import AdminModerationQueue from './AdminModerationQueue.jsx';
import AdminDashboardSummary from './AdminDashboardSummary.jsx';
import AdminPromotionsSection from './AdminPromotionsSection.jsx';
import AdminCommunitiesSection from './AdminCommunitiesSection.jsx';

export default function AdminPage({
  PageHeader,
  tab,
  setTab,
  loadAdmin,
  notify,
  initData,
  isStaff,
  stats,
  fmt,
  setSupportAdminOpen,
  supportAdminUnread,
  me,
  promotionAdminRows,
  setPromotionAdminOpen,
  setPromotionAdminAddOpen,
  loadPromotionAdmin,
  promotionAdminOpen,
  promotionAdminAddOpen,
  promotionAdminCommunityQuery,
  setPromotionAdminCommunityQuery,
  adminItems,
  promotionAdminCommunityId,
  setPromotionAdminCommunityId,
  promotionAdminDuration,
  setPromotionAdminDuration,
  promotionAdminAllowReplacement,
  setPromotionAdminAllowReplacement,
  promotionAdminSaving,
  createAdminPromotion,
  promotionAdminSelected,
  openPromotionAdminDetail,
  avatarUrl,
  categoryNames,
  promotionAdminConfirm,
  promotionAdminConfirming,
  setPromotionAdminConfirm,
  confirmPromotionAdminAction,
  promotionAdminDayDelta,
  setPromotionAdminDayDelta,
  promotionAdminForeverDraft,
  setPromotionAdminForeverDraft,
  promotionAdminFiniteDays,
  setPromotionAdminFiniteDays,
  staffQuery,
  setStaffQuery,
  staffLoading,
  searchStaff,
  staffResult,
  staffSaving,
  changeStaffRole,
  staffMembers,
  loadStaff,
  queue,
  queueHasMore,
  queueLoadingMore,
  loadMoreQueue,
  setReportReviewComment,
  setSelectedQueueItem,
  canModerate,
  moderateEdit,
  moderate,
  setRejecting,
  setRejectReason,
  canManage,
  adminCommunityCounts,
  adminCommunityTab,
  setAdminCommunityTab,
  adminCommunityQuery,
  setAdminCommunityQuery,
  filteredAdminItems,
  openAdminCommunity,
  adminFreeze,
  adminRestore,
  adminDelete,
  adminPurge
}) {
  return (
    <>
      <PageHeader eyebrow="УПРАВЛЕНИЕ ПЛАТФОРМОЙ" title="Панель управления" subtitle="Управление платформой, персоналом, публикациями и заявками." action={<button className="icon-button" onClick={()=>loadAdmin().catch(e=>notify(e.message))}><RefreshCw size={17}/></button>}/>
      {!initData ? <TelegramGate/> : !isStaff ? <EmptyState text="У этой учётной записи нет доступа к панели управления."/> : <div className="admin-page">
        <AdminDashboardSummary {...{ stats, fmt, setSupportAdminOpen, loadAdmin, notify, supportAdminUnread, me, promotionAdminRows, setPromotionAdminOpen, setPromotionAdminAddOpen, loadPromotionAdmin }} />
        <AdminPromotionsSection {...{ me, promotionAdminRows, setPromotionAdminOpen, setPromotionAdminAddOpen, loadPromotionAdmin, promotionAdminOpen, promotionAdminAddOpen, promotionAdminCommunityQuery, setPromotionAdminCommunityQuery, adminItems, promotionAdminCommunityId, setPromotionAdminCommunityId, promotionAdminDuration, setPromotionAdminDuration, promotionAdminAllowReplacement, setPromotionAdminAllowReplacement, promotionAdminSaving, createAdminPromotion, promotionAdminSelected, openPromotionAdminDetail, avatarUrl, categoryNames, fmt, promotionAdminConfirm, promotionAdminConfirming, setPromotionAdminConfirm, confirmPromotionAdminAction, promotionAdminDayDelta, setPromotionAdminDayDelta, promotionAdminForeverDraft, setPromotionAdminForeverDraft, promotionAdminFiniteDays, setPromotionAdminFiniteDays }} />
                <AdminStaffSection {...{ me, loadStaff, notify, staffQuery, setStaffQuery, staffLoading, searchStaff, staffResult, staffSaving, changeStaffRole, staffMembers }} />
        <AdminModerationQueue {...{ loadAdmin, loadMoreQueue, queue, queueHasMore, queueLoadingMore, notify, setReportReviewComment, setSelectedQueueItem, canModerate, moderateEdit, moderate, setRejecting, setRejectReason }} />
        <AdminCommunitiesSection {...{ canManage, loadAdmin, notify, adminCommunityCounts, adminCommunityTab, setAdminCommunityTab, adminCommunityQuery, setAdminCommunityQuery, filteredAdminItems, openAdminCommunity, avatarUrl, adminFreeze, adminRestore, adminDelete, adminPurge }} />
      </div>}
    </>
  );
}
