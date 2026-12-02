import { useMemo } from 'react';
import { isTelegramDestination, parseTelegramLink } from '../utils/telegram.js';

export default function useHomeData(communities, activePromotions, favoriteIds, votedIds) {
  const homeCommunities = useMemo(
    () => [...communities].sort((a, b) => Number(b.votes || 0) - Number(a.votes || 0)),
    [communities]
  );

  const activePromotedCommunities = useMemo(() => (activePromotions || []).map((promotion) => {
    if (promotion.community) {
      return { ...promotion.community, promotion_id: promotion.id, slot_number: promotion.slot_number, votes: 0, growth: 0, promotion: true };
    }
    if (promotion.channel_title) {
      return {
        id: `promotion-${promotion.id}`,
        promotion_id: promotion.id,
        slot_number: promotion.slot_number,
        title: promotion.channel_title,
        username: promotion.channel_username,
        link: promotion.channel_link,
        description: promotion.channel_description || '',
        kind: promotion.channel_kind || 'channel',
        avatar_path: promotion.channel_avatar_path || '',
        votes: 0,
        growth: 0,
        category: 'Telegram-канал',
        card_theme: 'default',
        is_external_promotion: true,
      };
    }
    return null;
  }).filter(Boolean).sort((a, b) => Number(a.slot_number || 99) - Number(b.slot_number || 99)), [activePromotions]);

  const promotionSlides = useMemo(() => {
    const slides = activePromotedCommunities.slice(0, 5);
    const paidPromotionCount = (activePromotions || []).filter((promotion) => Number(promotion.stars_amount || 0) > 0).length;
    // Кнопка размещения доступна, пока не заняты все пять платных мест.
    // Админский баннер не должен скрывать CTA, даже если вместе с ним уже пять карточек.
    if (paidPromotionCount < 5) slides.push({ id: 'promotion-ad-placeholder', isAdPlaceholder: true });
    return slides;
  }, [activePromotedCommunities, activePromotions]);

  const surpriseCommunities = useMemo(
    () => communities.filter((item) => Boolean(item.username || parseTelegramLink(item.link) || isTelegramDestination(item.link))),
    [communities]
  );
  const favCommunities = useMemo(
    () => communities.filter((item) => favoriteIds.has(Number(item.id))),
    [communities, favoriteIds]
  );
  const votedCommunities = useMemo(
    () => communities.filter((item) => votedIds.has(Number(item.id))),
    [communities, votedIds]
  );

  return {
    homeCommunities,
    activePromotedCommunities,
    promotionSlides,
    surpriseCommunities,
    favCommunities,
    votedCommunities,
  };
}
