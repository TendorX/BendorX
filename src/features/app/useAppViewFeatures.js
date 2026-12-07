import useCommunityPresentation from '../communities/hooks/useCommunityPresentation.js';
import useCatalogViewData from '../catalog/useCatalogViewData.js';
import useSurpriseDiscovery from '../home/useSurpriseDiscovery.js';

/** Подготавливает данные экранов и связывает сценарий случайного открытия Telegram. */
export default function useAppViewFeatures({
  categories, communities, media, me, favoriteIds, votedIds, storageUrl,
  activePromotions, surpriseState, setSurpriseState,
  surpriseWindowRef, surpriseWinnerRef, surprisePopupRef,
  tg, initData, api, notify,
}) {
  const presentation = useCommunityPresentation({
    categories, communities, media, me, favoriteIds, votedIds, storageUrl,
  });
  const catalog = useCatalogViewData({ communities, activePromotions });
  const surprise = useSurpriseDiscovery({
    surpriseCommunities: catalog.surpriseCommunities,
    surpriseState, setSurpriseState,
    surpriseWindowRef, surpriseWinnerRef, surprisePopupRef,
    tg, initData, api, notify,
  });

  return {
    ...presentation,
    ...catalog,
    ...surprise,
    filtered: communities,
    filteredCategories: categories,
  };
}
