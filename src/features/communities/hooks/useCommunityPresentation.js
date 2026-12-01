import { useMemo } from 'react';

/**
 * Подготовка данных сообщества для карточек и личного кабинета.
 * Здесь нет сетевых запросов и изменения состояния приложения.
 */
export default function useCommunityPresentation({
  categories,
  communities,
  media,
  me,
  favoriteIds,
  votedIds,
  storageUrl,
}) {
  const favCommunities = useMemo(
    () => communities.filter((item) => favoriteIds.has(Number(item.id))),
    [communities, favoriteIds],
  );

  const votedCommunities = useMemo(
    () => communities.filter((item) => votedIds.has(Number(item.id))),
    [communities, votedIds],
  );

  const myCommunities = useMemo(() => (me?.communities || []).map((item) => {
    const edit = (me?.community_edits || []).find(
      (entry) => Number(entry.community_id) === Number(item.id),
    );
    return edit
      ? {
          ...item,
          edit_status: edit.status,
          edit_reason: edit.reject_reason,
          edit_created_at: edit.created_at,
        }
      : item;
  }), [me]);

  const categoryLabel = (id) => (
    categories.find((item) => Number(item.id) === Number(id))?.title || 'Без категории'
  );

  const categoryNames = (item) => {
    const ids = Array.isArray(item?.category_ids) && item.category_ids.length
      ? item.category_ids
      : item?.category_id ? [item.category_id] : [];
    const names = [...new Set(ids.map(categoryLabel))];
    return names.length ? names.join(' · ') : (item?.category || 'Без категории');
  };

  const categoryCountLabel = (count) => {
    const number = Math.abs(Number(count)) % 100;
    const lastDigit = number % 10;
    if (number >= 11 && number <= 14) return 'категорий';
    if (lastDigit === 1) return 'категория';
    if (lastDigit >= 2 && lastDigit <= 4) return 'категории';
    return 'категорий';
  };

  const avatarUrl = (item) => {
    const path = media[item.id] || item.avatar_path;
    return path ? `${storageUrl}/storage/v1/object/public/community-media/${path}` : '';
  };

  return {
    favCommunities,
    votedCommunities,
    myCommunities,
    categoryLabel,
    categoryNames,
    categoryCountLabel,
    avatarUrl,
  };
}
