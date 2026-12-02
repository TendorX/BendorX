import { useCallback } from 'react';

export function useStaffActions({
  api, initData, role, staffQuery, setStaffLoading, setStaffMembers,
  setStaffResult, setStaffSaving, loadMe, notify
}) {
  const loadStaff = useCallback(async () => {
    if (!initData || role !== 'master_admin') return;
    setStaffLoading(true);
    try { setStaffMembers(await api('staff_list') || []); }
    finally { setStaffLoading(false); }
  }, [api, initData, role]);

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
      const updated = { ...person, role };
      setStaffResult(updated);
      await loadStaff();
      await loadMe();
      notify(role === 'user' ? 'Права пользователя сняты' : 'Роль успешно назначена');
    } catch (err) { notify(err.message); }
    finally { setStaffSaving(false); }
  };

  return { loadStaff, searchStaff, changeStaffRole };
}
