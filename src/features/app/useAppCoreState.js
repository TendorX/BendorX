import useAppNavigationState from '../navigation/useAppNavigationState.js';
import useCatalogState from '../catalog/useCatalogState.js';
import usePromotionState from '../promotions/usePromotionState.js';
import useAccountState from './useAccountState.js';
import useCommunityDetailsState from '../communities/hooks/useCommunityDetailsState.js';
import useReportState from '../moderation/useReportState.js';
import usePublicationState from '../profile/usePublicationState.js';

/** Объединяет базовое состояние навигации, каталога, аккаунта и публикаций. */
export default function useAppCoreState() {
  return {
    ...useAppNavigationState(),
    ...useCatalogState(),
    ...usePromotionState(),
    ...useAccountState(),
    ...useCommunityDetailsState(),
    ...useReportState(),
    ...usePublicationState(),
  };
}
