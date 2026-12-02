import { useCallback } from 'react';

/** Поиск сотрудников, загрузка списка и изменение ролей персонала. */
export default function useStaffManagement({
  api, notify, initData, me, staffQuery, setStaffQuery, setStaffResult,
  setStaffMembers, setStaffLoading, setStaffSaving, loadMe,
}) {
  const loadStaff = useCallback(async () => {
    if (!initData || me?.role !== 'master_admin') return;
    setStaffLoading(true);
    try { setStaffMembers(await api('staff_list') || []); }
    finally { setStaffLoading(false); }
  }, [api, initData, me?.role, setStaffLoading, setStaffMembers]);

  const searchStaff = async () => {
    if (!staffQuery.trim()) return notify('Введи Telegram ID или username.');
    setStaffLoading(true);
    setStaffResult(null);
    try { setStaffResult(await api('staff_search', { query: staffQuery.trim() })); }
    catch (err) { notify(err.message); }
    finally { setStaffLoading(false); }
  };

  const changeStaffRole = async (person, role) => {
    const label = role === 'admin' ? 'администратором' : role === 'moderator' ? 'модератором' : 'обычным пользователем';
    if (!window.confirm(`Изменить роль пользователя ${person.name || person.username || person.tid} на «${label}»?`)) return;
    setStaffSaving(true);
    try {
      await api('staff_set_role', { target_tid: person.tid, role });
      setStaffResult({ ...person, role });
      await loadStaff();
      await loadMe();
      notify(role === 'user' ? 'Права пользователя сняты' : 'Роль успешно назначена');
    } catch (err) { notify(err.message); }
    finally { setStaffSaving(false); }
  };

  return { loadStaff, searchStaff, changeStaffRole };
}
