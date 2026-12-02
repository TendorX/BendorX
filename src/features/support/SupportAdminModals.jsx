import {
  Check, ChevronRight, Headset, LoaderCircle, RefreshCw, Send, X,
} from 'lucide-react';
import { EmptyState } from '../../components/common/AppOverlays.jsx';

/** Модальные окна административной очереди технической поддержки. */
export default function SupportAdminModals({
  supportAdminOpen, setSupportAdminOpen, supportAdminSelectedId, setSupportAdminSelectedId,
  setSupportAdminReplyDraft, supportAdminUnread, loadAdmin, notify,
  supportAdminView, setSupportAdminView, supportAdminTickets, openAdminSupportTicket,
  supportStatusLabel, supportCategoryLabel, canManage, replyAdminSupportTicket,
  supportAdminReplyDraft, supportAdminSending, setAdminSupportStatus,
}) {
  return (
    <>
      {supportAdminOpen && <div className="modal-backdrop support-center-backdrop" onClick={() => { setSupportAdminOpen(false); setSupportAdminSelectedId(null); setSupportAdminReplyDraft(''); }}>
        <section className="support-center-modal" role="dialog" aria-modal="true" aria-label="Техподдержка" onClick={e => e.stopPropagation()}>
          <button type="button" className="modal-close" onClick={() => { setSupportAdminOpen(false); setSupportAdminSelectedId(null); setSupportAdminReplyDraft(''); }} aria-label="Закрыть"><X size={18}/></button>
          <div className="support-center-heading"><div><span className="support-ticket-number">РАБОТА С ОБРАЩЕНИЯМИ</span><h2><Headset size={20}/> Техподдержка {supportAdminUnread && <i className="support-unread-dot"/>}</h2><p>Новые обращения остаются в рабочей очереди, решённые — в архиве.</p></div><button type="button" className="text-action" onClick={() => loadAdmin().catch(err => notify(err.message))}><RefreshCw size={14}/> Обновить</button></div>
          <div className="support-admin-tabs">
            <button type="button" className={supportAdminView === 'active' ? 'active' : ''} onClick={() => setSupportAdminView('active')}>Активные <span>{supportAdminTickets.filter(t => !['resolved', 'closed'].includes(t.status)).length}</span></button>
            <button type="button" className={supportAdminView === 'archive' ? 'active' : ''} onClick={() => setSupportAdminView('archive')}>Архив <span>{supportAdminTickets.filter(t => ['resolved', 'closed'].includes(t.status)).length}</span></button>
          </div>
          {supportAdminTickets.filter(ticket => supportAdminView === 'archive' ? ['resolved', 'closed'].includes(ticket.status) : !['resolved', 'closed'].includes(ticket.status)).length ? <div className="support-admin-list support-center-list">
            {supportAdminTickets.filter(ticket => supportAdminView === 'archive' ? ['resolved', 'closed'].includes(ticket.status) : !['resolved', 'closed'].includes(ticket.status)).map(ticket => <button type="button" key={ticket.id} className="support-admin-row" onClick={() => openAdminSupportTicket(ticket.id)}>
              <span><b>{ticket.subject}</b><small>№{ticket.id} · {ticket.user_name}{ticket.user_username ? ' · @' + ticket.user_username : ''} · {new Date(ticket.updated_at || ticket.created_at).toLocaleDateString('ru-RU')}</small></span>
              <span className={'support-status support-status-' + ticket.status}>{supportStatusLabel(ticket.status)}</span><ChevronRight size={17}/>
            </button>)}
          </div> : <EmptyState text={supportAdminView === 'archive' ? 'В архиве пока нет обращений.' : 'Активных обращений нет.'}/>}
        </section>
      </div>}
      {supportAdminOpen && supportAdminSelectedId && supportAdminTickets.filter(ticket => Number(ticket.id) === Number(supportAdminSelectedId)).map(ticket => <div className="modal-backdrop support-ticket-modal-backdrop" key={ticket.id} onClick={() => { setSupportAdminSelectedId(null); setSupportAdminReplyDraft(''); }}>
        <section className="detail-modal support-ticket-dialog" role="dialog" aria-modal="true" aria-label={'Обращение ' + ticket.id} onClick={e => e.stopPropagation()}>
          <button type="button" className="modal-close" onClick={() => { setSupportAdminSelectedId(null); setSupportAdminReplyDraft(''); }} aria-label="Закрыть"><X size={18}/></button>
          <div className="support-admin-detail-head"><div><span className="support-ticket-number">ОБРАЩЕНИЕ №{ticket.id}</span><h2>{ticket.subject}</h2><small>{ticket.user_name}{ticket.user_username ? ' · @' + ticket.user_username : ''} · {supportCategoryLabel(ticket.category)}</small></div><span className={'support-status support-status-' + ticket.status}>{supportStatusLabel(ticket.status)}</span></div>
          <div className="support-conversation support-admin-conversation">{(ticket.messages || []).map(message => <article className={'support-message ' + (message.sender_role === 'staff' ? 'support-message-staff' : 'support-message-user')} key={message.id}><div className="support-message-meta"><b>{message.sender_role === 'staff' ? 'Техподдержка' : ticket.user_name}</b><time>{new Date(message.created_at).toLocaleString('ru-RU')}</time></div><p>{message.body}</p></article>)}</div>
          {canManage ? <>
            <form className="support-reply-form" onSubmit={replyAdminSupportTicket}><textarea rows={3} maxLength={4000} value={supportAdminReplyDraft} onChange={e => setSupportAdminReplyDraft(e.target.value)} placeholder="Ответ пользователю…"/><div><small>{supportAdminReplyDraft.length}/4000</small><button className="primary-button" type="submit" disabled={supportAdminSending || supportAdminReplyDraft.trim().length < 2}>{supportAdminSending ? <LoaderCircle className="spin" size={15}/> : <Send size={15}/>} Ответить</button></div></form>
            <div className="support-admin-actions">{['resolved', 'closed'].includes(ticket.status) ? <button className="approve-button" onClick={() => setAdminSupportStatus(ticket.id, 'in_progress')}><RefreshCw size={15}/> Вернуть в работу</button> : <><button className="secondary-button" onClick={() => setAdminSupportStatus(ticket.id, 'in_progress')}>В работу</button><button className="approve-button" onClick={() => setAdminSupportStatus(ticket.id, 'resolved')}><Check size={15}/> Решено</button></>}</div>
          </> : <small className="staff-footnote">Просмотр обращений доступен в режиме чтения.</small>}
        </section>
      </div>)}
    </>
  );
}
