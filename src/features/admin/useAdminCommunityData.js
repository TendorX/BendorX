import { useMemo } from 'react';

export default function useAdminCommunityData(adminItems, adminCommunityTab, adminCommunityQuery) {
  const filteredAdminItems = useMemo(() => {
    const needle = adminCommunityQuery.trim().toLocaleLowerCase('ru');
    return (adminItems || []).filter((item) => {
      const isDeleted = Boolean(item.deleted_at) || item.status === 'deleted';
      const isFrozen = !isDeleted && item.status === 'frozen';
      const inTab = adminCommunityTab === 'deleted' ? isDeleted
        : adminCommunityTab === 'frozen' ? isFrozen : !isDeleted && !isFrozen;
      if (!inTab) return false;
      if (!needle) return true;
      return [item.title, item.username, item.link].some((value) => String(value || '').toLocaleLowerCase('ru').includes(needle));
    });
  }, [adminItems, adminCommunityTab, adminCommunityQuery]);

  const adminCommunityCounts = useMemo(() => (adminItems || []).reduce((counts, item) => {
    if (Boolean(item.deleted_at) || item.status === 'deleted') counts.deleted += 1;
    else if (item.status === 'frozen') counts.frozen += 1;
    else counts.active += 1;
    return counts;
  }, { active: 0, frozen: 0, deleted: 0 }), [adminItems]);

  return { filteredAdminItems, adminCommunityCounts };
}
