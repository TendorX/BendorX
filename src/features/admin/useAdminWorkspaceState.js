import { useState } from 'react';

/** Локальное состояние очереди модерации, управления сообществами и персоналом. */
export default function useAdminWorkspaceState() {
  const [queue, setQueue] = useState([]);
  const [queueCursors, setQueueCursors] = useState({ reports: null, submissions: null, edits: null });
  const [queueHasMore, setQueueHasMore] = useState(false);
  const [queueLoadingMore, setQueueLoadingMore] = useState(false);
  const [selectedQueueItem, setSelectedQueueItem] = useState(null);
  const [stats, setStats] = useState(null);
  const [adminItems, setAdminItems] = useState([]);
  const [ownerVerifiedSaving, setOwnerVerifiedSaving] = useState(false);
  const [adminCommunityTab, setAdminCommunityTab] = useState('active');
  const [adminCommunityQuery, setAdminCommunityQuery] = useState('');
  const [staffQuery, setStaffQuery] = useState('');
  const [staffResult, setStaffResult] = useState(null);
  const [staffMembers, setStaffMembers] = useState([]);
  const [staffLoading, setStaffLoading] = useState(false);
  const [staffSaving, setStaffSaving] = useState(false);
  const [rejecting, setRejecting] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [reportReviewComment, setReportReviewComment] = useState('');
  const [reportActionItem, setReportActionItem] = useState(null);
  const [reportActionChoice, setReportActionChoice] = useState('none');
  const [reportActionReason, setReportActionReason] = useState('');
  const [communityAction, setCommunityAction] = useState(null);
  const [communityActionReason, setCommunityActionReason] = useState('');
  const [communityActionSaving, setCommunityActionSaving] = useState(false);
  const [adminInsights, setAdminInsights] = useState(null);
  const [adminInsightsLoading, setAdminInsightsLoading] = useState(false);
  const [adminEditReason, setAdminEditReason] = useState('');

  return {
    queue, setQueue,
    queueCursors, setQueueCursors,
    queueHasMore, setQueueHasMore,
    queueLoadingMore, setQueueLoadingMore,
    selectedQueueItem, setSelectedQueueItem,
    stats, setStats,
    adminItems, setAdminItems,
    ownerVerifiedSaving, setOwnerVerifiedSaving,
    adminCommunityTab, setAdminCommunityTab,
    adminCommunityQuery, setAdminCommunityQuery,
    staffQuery, setStaffQuery,
    staffResult, setStaffResult,
    staffMembers, setStaffMembers,
    staffLoading, setStaffLoading,
    staffSaving, setStaffSaving,
    rejecting, setRejecting,
    rejectReason, setRejectReason,
    reportReviewComment, setReportReviewComment,
    reportActionItem, setReportActionItem,
    reportActionChoice, setReportActionChoice,
    reportActionReason, setReportActionReason,
    communityAction, setCommunityAction,
    communityActionReason, setCommunityActionReason,
    communityActionSaving, setCommunityActionSaving,
    adminInsights, setAdminInsights,
    adminInsightsLoading, setAdminInsightsLoading,
    adminEditReason, setAdminEditReason,
  };
}
