import usePromotionManagement from '../promotions/usePromotionManagement.js';
import usePromoPostActions from '../promotions/usePromoPostActions.js';

/** Объединяет покупку и администрирование баннеров с публикацией промопостов. */
export default function useAppPromotionFeatures({ promotion, promoPost }) {
  const placements = usePromotionManagement(promotion);
  const posts = usePromoPostActions(promoPost);
  return { ...placements, ...posts };
}
