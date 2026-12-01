import { Search, Trash2 } from 'lucide-react';
import { STATUS } from '../../config/appConfig.js';
import { EmptyState } from '../../components/common/AppOverlays.jsx';

export default function AdminCommunitiesSection({
  canManage, loadAdmin, notify, adminCommunityCounts, adminCommunityTab,
  setAdminCommunityTab, adminCommunityQuery, setAdminCommunityQuery,
  filteredAdminItems, openAdminCommunity, avatarUrl, adminFreeze,
  adminRestore, adminDelete, adminPurge,
}) {
  if (!canManage) return null;

  return (
              {canManage && <section className="admin-communities-section">
                <div className="section-head"><div><h3>Сообщества</h3><p className="staff-caption">Удалённые сообщества остаются в архиве и резервируют ссылку. Повторная подача станет возможна только после окончательного удаления.</p></div><button className="text-action" onClick={()=>loadAdmin().catch(e=>notify(e.message))}>Обновить</button></div>
                <div className="admin-community-tabs">
                  {[
                    ['active','Активные',adminCommunityCounts.active],
                    ['frozen','Замороженные',adminCommunityCounts.frozen],
                    ['deleted','Удалённые',adminCommunityCounts.deleted],
                  ].map(([id,label,count])=><button key={id} className={adminCommunityTab===id?'active':''} onClick={()=>setAdminCommunityTab(id)}>{label}<span>{count}</span></button>)}
                </div>
                <div className="staff-search-row admin-community-search"><Search size={17}/><input value={adminCommunityQuery} onChange={e=>setAdminCommunityQuery(e.target.value)} placeholder="Найти по названию или @username…"/>{adminCommunityQuery && <button className="text-action" onClick={()=>setAdminCommunityQuery('')}>Сбросить</button>}</div>
                {filteredAdminItems.length ? filteredAdminItems.map(item=>{
                  const isDeleted = Boolean(item.deleted_at) || item.status === 'deleted';
                  const isFrozen = !isDeleted && item.status === 'frozen';
                  return <div className={`my-pub admin-community-row ${isFrozen || isDeleted ? 'admin-community-priority' : ''}`} key={item.id} role="group" tabIndex={0} aria-label={`Карточка сообщества: ${item.title}. Нажмите, чтобы открыть.`} onClick={()=>openAdminCommunity(item)} onKeyDown={e=>{if(e.target===e.currentTarget&&(e.key==='Enter'||e.key===' ')){e.preventDefault();openAdminCommunity(item);}}}>
                    <button type="button" className="admin-community-open" aria-label={`Открыть панель сообщества: ${item.title}`}>
                      {avatarUrl(item) ? <img className="admin-community-avatar" src={avatarUrl(item)} alt=""/> : <span className="admin-community-avatar admin-community-avatar-fallback">{(item.title || '?').slice(0,1).toUpperCase()}</span>}
                      <span className="admin-community-info"><b>{item.title}</b><small>{item.username && !String(item.username).startsWith('priv_') ? '@' + item.username : 'Закрытое сообщество'} · <span className={`status status-${item.status}`}>{STATUS[item.status]?.[0] || item.status}</span>{item.owner_verified && <> · <span className="status status-approved">Подтверждено</span></>}</small>
                      {(item.admin_action_reason || item.admin_action_at) && <small className="admin-community-reason">{item.admin_action_reason ? `Причина: ${item.admin_action_reason}` : ''}{item.admin_action_at ? ` · ${new Date(item.admin_action_at).toLocaleString('ru-RU')}` : ''}</small>}</span>
                    </button>
                    <div className="admin-community-actions">
                      {!isDeleted && !isFrozen && item.status === 'approved' && <button className="secondary-button" onClick={e=>{e.stopPropagation();adminFreeze(item);}}>Заморозить</button>}
                      {(isFrozen || isDeleted) && <button className="approve-button" onClick={e=>{e.stopPropagation();adminRestore(item);}}>Восстановить</button>}
                      {!isDeleted && <button className="icon-button danger" aria-label={`Переместить в архив: ${item.title}`} title="Переместить в удалённые" onClick={e=>{e.stopPropagation();adminDelete(item);}}><Trash2 size={16}/></button>}
                      {isDeleted && <button className="icon-button danger" aria-label={`Удалить окончательно: ${item.title}`} title="Удалить окончательно" onClick={e=>{e.stopPropagation();adminPurge(item);}}><Trash2 size={16}/></button>}
                    </div>
                  </div>;
                }) : <EmptyState text={adminCommunityQuery ? "Ничего не найдено." : adminCommunityTab==='deleted' ? "Архив удалённых сообществ пуст." : adminCommunityTab==='frozen' ? "Замороженных сообществ нет." : "Активных сообществ нет."}/>} 
              </section>}
  );
}
