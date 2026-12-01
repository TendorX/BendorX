import { useState } from 'react';

/** Локальное состояние пользовательских и административных рекламных размещений. */
export default function usePromotionState() {
  const [promotionOpen, setPromotionOpen] = useState(false);
  const [promotionCommunityId, setPromotionCommunityId] = useState('');
  const [promotionTelegramLink, setPromotionTelegramLink] = useState('');
  const [promotionPreview, setPromotionPreview] = useState(null);
  const [promotionAvatarPath, setPromotionAvatarPath] = useState('');
  const [promotionPreviewLoading, setPromotionPreviewLoading] = useState(false);
  const [promotionPreviewMessage, setPromotionPreviewMessage] = useState('');
  const [promotionDuration, setPromotionDuration] = useState('3');
  const [promotionPurchasing, setPromotionPurchasing] = useState(false);
  const [activePromotions, setActivePromotions] = useState([]);
  const [promotionAdminRows, setPromotionAdminRows] = useState([]);
  const [promotionAdminCommunityId, setPromotionAdminCommunityId] = useState('');
  const [promotionAdminCommunityQuery, setPromotionAdminCommunityQuery] = useState('');
  const [promotionAdminDuration, setPromotionAdminDuration] = useState('7');
  const [promotionAdminAllowReplacement, setPromotionAdminAllowReplacement] = useState(false);
  const [promotionAdminSaving, setPromotionAdminSaving] = useState(false);
  const [promotionAdminSelected, setPromotionAdminSelected] = useState(null);
  const [promotionAdminDayDelta, setPromotionAdminDayDelta] = useState(0);
  const [promotionAdminForeverDraft, setPromotionAdminForeverDraft] = useState(false);
  const [promotionAdminFiniteDays, setPromotionAdminFiniteDays] = useState(7);
  const [promotionAdminConfirm, setPromotionAdminConfirm] = useState(null);
  const [promotionAdminConfirming, setPromotionAdminConfirming] = useState(false);
  const [promotionAdminOpen, setPromotionAdminOpen] = useState(false);
  const [promotionAdminAddOpen, setPromotionAdminAddOpen] = useState(false);

  return {
    promotionOpen, setPromotionOpen,
    promotionCommunityId, setPromotionCommunityId,
    promotionTelegramLink, setPromotionTelegramLink,
    promotionPreview, setPromotionPreview,
    promotionAvatarPath, setPromotionAvatarPath,
    promotionPreviewLoading, setPromotionPreviewLoading,
    promotionPreviewMessage, setPromotionPreviewMessage,
    promotionDuration, setPromotionDuration,
    promotionPurchasing, setPromotionPurchasing,
    activePromotions, setActivePromotions,
    promotionAdminRows, setPromotionAdminRows,
    promotionAdminCommunityId, setPromotionAdminCommunityId,
    promotionAdminCommunityQuery, setPromotionAdminCommunityQuery,
    promotionAdminDuration, setPromotionAdminDuration,
    promotionAdminAllowReplacement, setPromotionAdminAllowReplacement,
    promotionAdminSaving, setPromotionAdminSaving,
    promotionAdminSelected, setPromotionAdminSelected,
    promotionAdminDayDelta, setPromotionAdminDayDelta,
    promotionAdminForeverDraft, setPromotionAdminForeverDraft,
    promotionAdminFiniteDays, setPromotionAdminFiniteDays,
    promotionAdminConfirm, setPromotionAdminConfirm,
    promotionAdminConfirming, setPromotionAdminConfirming,
    promotionAdminOpen, setPromotionAdminOpen,
    promotionAdminAddOpen, setPromotionAdminAddOpen,
  };
}
