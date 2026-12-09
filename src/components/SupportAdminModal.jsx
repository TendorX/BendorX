import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronRight, ExternalLink, Headset, LoaderCircle, RefreshCw, Send, X } from 'lucide-react';
import { EmptyState } from './AppStates.jsx';
import { supportStatusLabel, supportCategoryLabel } from '../utils/support.js';

export default function SupportAdminModal({ open, selectedId, setSelectedId, setOpen, replyDraft, setReplyDraft, unread, view, setView, tickets, hasMore, loadMoreTickets, loadMoreMessages, refreshTickets, notify, api, openTicket, canManage, replyTicket, sending, setStatus, openTelegramUser }) {
  const conversationRef = useRef(null);
  const [contactSending, setContactSending] = useState(false);
  const contactAuthor = async (ticket) => {
    if (ticket.user_username) {
      openTelegramUser?.(ticket.user_username, ticket.user_tid);
      return;
    }
    if (!ticket.user_tid || contactSending) return;
    setContactSending(true);
    try {
      await api('support_admin_contact', { ticket_id: ticket.id });
      notify('Ссылка на профиль отправлена в чат администрации. Открой её в сообщении бота.');
    } catch (err) {
      notify(err.message || 'Не удалось отправить ссылку на профиль.');
    } finally {
      setContactSending(false);
    }
  };
  const selectedTicket = tickets.find(ticket => Number(ticket.id) === Number(selectedId));
  const messageCount = selectedTicket?.messages?.length || 0;
  useEffect(() => {
    if (!open || !selectedId) return;
    const lastMessage = conversationRef.current?.lastElementChild;
    if (lastMessage) lastMessage.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [open, selectedId, messageCount]);

  const closeList = () => { setOpen(false); setSelectedId(null); setReplyDraft(''); };
  const closeTicket = () => { setSelectedId(null); setReplyDraft(''); };
  return (
    <>
      {open && <div className="modal-backdrop support-center-backdrop" onClick={closeList}>
        <section className="support-center-modal" role="dialog" aria-modal="true" aria-label="Техподдержка" onClick={e=>e.stopPropagation()}>
          <button type="button" className="modal-close" onClick={closeList} aria-label="Закрыть"><X size={18}/></button>
          <div className="support-center-heading"><div><span className="support-ticket-number">РАБОТА С ОБРАЩЕНИЯМИ</span><h2><Headset size={20}/> Техподдержка {unread && <i className="support-unread-dot"/>}</h2><p>Новые обращения остаются в рабочей очереди, решённые — в архиве.</p></div><button type="button" className="text-action" onClick={()=>refreshTickets().catch(err=>notify(err.message))}><RefreshCw size={14}/> Обновить</button></div>
          <div className="support-admin-tabs">
            <button type="button" className={view==='active'?'active':''} onClick={()=>setView('active')}>Активные <span>{tickets.filter(t=>!['resolved','closed'].includes(t.status)).length}</span></button>
            <button type="button" className={view==='archive'?'active':''} onClick={()=>setView('archive')}>Архив <span>{tickets.filter(t=>['resolved','closed'].includes(t.status)).length}</span></button>
          </div>
          {tickets.filter(ticket=>view==='archive'?['resolved','closed'].includes(ticket.status):!['resolved','closed'].includes(ticket.status)).length ? <div className="support-admin-list support-center-list">
            {tickets.filter(ticket=>view==='archive'?['resolved','closed'].includes(ticket.status):!['resolved','closed'].includes(ticket.status)).map(ticket=><button type="button" key={ticket.id} className="support-admin-row" onClick={()=>openTicket(ticket.id)}>
              <span><b>{ticket.subject}</b><small>№{ticket.id} · {ticket.user_name}{ticket.user_username?' · @'+ticket.user_username:''} · {new Date(ticket.updated_at||ticket.created_at).toLocaleDateString('ru-RU')}</small></span>
              <span className={'support-status support-status-'+ticket.status}>{supportStatusLabel(ticket.status)}</span><ChevronRight size={17}/>
            </button>)}
          </div> : <EmptyState text={view==='archive'?'В архиве пока нет обращений.':'Активных обращений нет.'}/>}
          {hasMore && <button type="button" className="secondary-button support-load-more" onClick={loadMoreTickets}>Загрузить ещё обращения</button>}
        </section>
      </div>}
      {open && selectedId && tickets.filter(ticket=>Number(ticket.id)===Number(selectedId)).map(ticket=><div className="modal-backdrop support-ticket-modal-backdrop" key={ticket.id} onClick={closeTicket}>
        <section className="detail-modal support-ticket-dialog" role="dialog" aria-modal="true" aria-label={'Обращение '+ticket.id} onClick={e=>e.stopPropagation()}>
          <button type="button" className="modal-close" onClick={closeTicket} aria-label="Закрыть"><X size={18}/></button>
          <div className="support-admin-detail-head"><div><span className="support-ticket-number">ОБРАЩЕНИЕ №{ticket.id}</span><h2>{ticket.subject}</h2><small>{ticket.user_name}{ticket.user_username?' · @'+ticket.user_username:''} · {supportCategoryLabel(ticket.category)}</small><button type="button" className="text-action support-user-profile-link" onClick={()=>contactAuthor(ticket)} disabled={contactSending || (!ticket.user_username && !ticket.user_tid)}><ExternalLink size={14}/> Связаться</button></div><span className={'support-status support-status-'+ticket.status}>{supportStatusLabel(ticket.status)}</span></div>
          <div className="support-conversation support-admin-conversation" ref={conversationRef}>{ticket.messages_has_more && <button type="button" className="text-action support-history-more" onClick={()=>loadMoreMessages(ticket.id)}>Загрузить предыдущие сообщения</button>}{(ticket.messages||[]).map(message=><article className={'support-message '+(message.sender_role==='staff'?'support-message-staff':'support-message-user')} key={message.id}><div className="support-message-meta"><b>{message.sender_name || (message.sender_role==='staff'?'Техподдержка':ticket.user_name)}</b><time>{new Date(message.created_at).toLocaleString('ru-RU')}</time></div><p>{message.body}</p></article>)}</div>
          {canManage ? <>
            {ticket.status === 'in_progress' ? (
              <form className="support-reply-form" onSubmit={replyTicket}><textarea rows={3} maxLength={4000} value={replyDraft} onChange={e=>setReplyDraft(e.target.value)} placeholder="Ответ пользователю…"/><div><small>{replyDraft.length}/4000</small><button className="primary-button" type="submit" disabled={sending||replyDraft.trim().length<2}>{sending?<LoaderCircle className="spin" size={15}/>:<Send size={15}/>} Ответить</button></div></form>
            ) : (
              <small className="staff-footnote">Чтобы ответить пользователю, сначала нажми «В работу».</small>
            )}
            {ticket.status === 'in_progress' && <small className="staff-footnote">Обращение в работе — отвечать могут все сотрудники поддержки.</small>}
            <div className="support-admin-actions">{['resolved','closed'].includes(ticket.status) ? <button className="approve-button" onClick={()=>setStatus(ticket.id,'in_progress')}><RefreshCw size={15}/> Вернуть в работу</button> : <>{ticket.status !== 'in_progress' && <button className="secondary-button" onClick={()=>setStatus(ticket.id,'in_progress')}>В работу</button>}<button className="approve-button" onClick={()=>setStatus(ticket.id,'resolved')}><Check size={15}/> Решено</button></>}</div>
          </> : <small className="staff-footnote">Просмотр обращений доступен в режиме чтения.</small>}
        </section>
      </div>)}
    </>
  );
}
