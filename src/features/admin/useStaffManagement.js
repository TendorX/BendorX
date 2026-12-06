import { useCallback, useRef } from 'react';

/** Поиск сотрудников, загрузка списка и изменение ролей персонала. */
export default function useStaffManagement({
  api, notify, initData, me, staffQuery, setStaffQuery, setStaffResult,
  setStaffMembers, setStaffLoading, setStaffSaving, loadMe,
}) {
  const staffListRequestIdRef = useRef(0);
  const staffSearchRequestIdRef = useRef(0);
  const staffLoadingRequestIdRef = useRef(0);
  const staffRoleChangeInFlightRef = useRef(false);

  const loadStaff = useCallback(async () => {
    const requestId = ++staffListRequestIdRef.current;
    if (!initData || me?.role !== 'master_admin') {
      staffSearchRequestIdRef.current += 1;
      staffLoadingRequestIdRef.current += 1;
      setStaffLoading(false);
      return;
    }
    const loadingRequestId = ++staffLoadingRequestIdRef.current;
    setStaffLoading(true);
    try {
      const rows = await api('staff_list');
      if (requestId === staffListRequestIdRef.current) setStaffMembers(rows || []);
    } finally {
      if (loadingRequestId === staffLoadingRequestIdRef.current) setStaffLoading(false);
    }
  }, [api, initData, me?.role, setStaffLoading, setStaffMembers]);

  const searchStaff = async () => {
    if (!initData || me?.role !== 'master_admin') {
      staffSearchRequestIdRef.current += 1;
      staffLoadingRequestIdRef.current += 1;
      setStaffLoading(false);
      return;
    }
    if (!staffQuery.trim()) return notify('Введи Telegram ID или username.');
    const requestId = ++staffSearchRequestIdRef.current;
    const loadingRequestId = ++staffLoadingRequestIdRef.current;
    setStaffLoading(true);
    setStaffResult(null);
    try {
      const result = await api('staff_search', { query: staffQuery.trim() });
      if (requestId === staffSearchRequestIdRef.current) setStaffResult(result);
    } catch (err) {
      if (requestId === staffSearchRequestIdRef.current) notify(err.message);
    } finally {
      if (loadingRequestId === staffLoadingRequestIdRef.current) setStaffLoading(false);
    }
  };

  const changeStaffRole = async (person, role) => {
    if (staffRoleChangeInFlightRef.current) return;
    const label = role === 'admin' ? 'администратором' : role === 'moderator' ? 'модератором' : 'обычным пользователем';
    if (!window.confirm(`Изменить роль пользователя ${person.name || person.username || person.tid} на «${label}»?`)) return;
    staffRoleChangeInFlightRef.current = true;
    setStaffSaving(true);
    try {
      await api('staff_set_role', { target_tid: person.tid, role });
      setStaffResult({ ...person, role });
      await loadStaff();
      await loadMe();
      notify(role === 'user' ? 'Права пользователя сняты' : 'Роль успешно назначена');
    } catch (err) { notify(err.message); }
    finally {
      staffRoleChangeInFlightRef.current = false;
      setStaffSaving(false);
    }
  };

  return { loadStaff, searchStaff, changeStaffRole };
}
