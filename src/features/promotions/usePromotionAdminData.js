import { useCallback, useState } from 'react';

/** Состояние и загрузка списка рекламных размещений в админ-панели. */
export default function usePromotionAdminData({ api, initData, role }) {
  const [promotionAdminRows, setPromotionAdminRows] = useState([]);

  const loadPromotionAdmin = useCallback(async () => {
    if (!initData || !['master_admin', 'admin'].includes(role)) return;
    const rows = await api('promotion_admin_list');
    setPromotionAdminRows(rows || []);
  }, [api, initData, role]);

  return {
    promotionAdminRows,
    setPromotionAdminRows,
    loadPromotionAdmin,
  };
}
