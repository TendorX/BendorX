import PromotionModals from '../promotions/PromotionModals.jsx';
import CommunityEditModal from '../communities/CommunityEditModal.jsx';
import ModerationModals from '../moderation/ModerationModals.jsx';
import SupportAdminModals from '../support/SupportAdminModals.jsx';

export default function AppModalLayer({
  promotionProps,
  communityEditProps,
  moderationProps,
  supportProps,
}) {
  return (
    <>
      <PromotionModals {...promotionProps} />
      <CommunityEditModal {...communityEditProps} />
      <ModerationModals {...moderationProps} />
      <SupportAdminModals {...supportProps} />
    </>
  );
}
