import { Headset, ChevronRight, LayoutDashboard } from 'lucide-react';

export default function AdminDashboardSummary({
  stats, fmt, setSupportAdminOpen, loadAdmin, notify, supportAdminUnread,
  me, promotionAdminRows, setPromotionAdminOpen, setPromotionAdminAddOpen,
  loadPromotionAdmin,
}) {
  return (
    <>
      <div className="metric-grid admin-metrics">{[['Пользователи',stats?.users],['Онлайн 24 ч.',stats?.active24h],['На модерации',stats?.pending],['Голосов',stats?.votes]].map(([label,value])=><div className="admin-stat" key={label}><b>{fmt(value)}</b><small>{label}</small></div>)}</div>
              <button type="button" className="admin-support-launch" onClick={()=>{setSupportAdminOpen(true);loadAdmin().catch(err=>notify(err.message));}}>
                <span className="admin-support-launch-icon"><Headset size={20}/></span>
                <span><b>Техподдержка</b><small>Обращения пользователей и история переписок</small></span>
                {supportAdminUnread && <i className="support-unread-dot" aria-label="Есть непрочитанные сообщения"/>}
                <ChevronRight size={18}/>
              </button>
              {["master_admin", "admin"].includes(me?.role) && <button type="button" className="admin-support-launch promotion-admin-launch" onClick={()=>{setPromotionAdminOpen(true);setPromotionAdminAddOpen(false);loadPromotionAdmin().catch(e=>notify(e.message));}}>
                <span className="admin-support-launch-icon"><LayoutDashboard size={20}/></span>
                <span><b>Управление баннерами</b><small>{promotionAdminRows.filter(row=>["active","pending"].includes(row.status)).length} из 5 рекламных мест занято</small></span>
                <ChevronRight size={18}/>
              </button>}
    </>
  );
}
