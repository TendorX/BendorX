import useModerationActions from '../moderation/useModerationActions.js';
import useCommunityAdminActions from '../admin/useCommunityAdminActions.js';
import useAdminCommunityData from '../admin/useAdminCommunityData.js';
import useStaffManagement from '../admin/useStaffManagement.js';

/** Объединяет административные операции, модерацию, списки и управление персоналом. */
export default function useAppAdminFeatures({
  moderation, communityAdmin, communityData, staff,
}) {
  const moderationActions = useModerationActions(moderation);
  const communityAdminActions = useCommunityAdminActions(communityAdmin);
  const adminData = useAdminCommunityData(...communityData);
  const staffActions = useStaffManagement(staff);
  return { ...moderationActions, ...communityAdminActions, ...adminData, ...staffActions };
}
