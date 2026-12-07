import useCatalogData from '../catalog/useCatalogData.js';
import useSectionNavigation from '../navigation/useSectionNavigation.js';

/** Сборка каталога: загрузка сообществ, рейтинга и переходы между разделами. */
export default function useAppCatalogFeatures({ catalog, navigation }) {
  const data = useCatalogData(catalog);
  const sections = useSectionNavigation({ ...navigation, loadPublic: data.loadPublic });
  return { ...data, ...sections };
}
