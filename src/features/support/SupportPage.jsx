import {
  ArrowLeft,
  ChevronRight,
  Headset,
  LoaderCircle,
  Plus,
  RefreshCw,
  Send,
} from 'lucide-react';
import { EmptyState, TelegramGate } from '../../components/common/AppOverlays.jsx';

/** Пользовательский экран техподдержки. Состояние и API-действия передаются из feature hooks. */
export default function SupportPage({
  PageHeader,
  initData,
  supportState,
  supportActions,
  supportStatusLabel,
  supportCategoryLabel,
  loadSupportTickets,
  notify,
}) {
  const {
    supportTickets,
    supportSelectedTicketId,
    setSupportSelectedTicketId,
    supportReplyDraft,
    setSupportReplyDraft,
    supportSending,
    supportCreateOpen,
    setSupportCreateOpen,
    supportSubject,
    setSupportSubject,
    supportCategory,
    setSupportCategory,
    supportMessage,
    setSupportMessage,
    supportLoading,
  } = supportState;

  const {
    openSupportTicket,
    createSupportTicket,
    replySupportTicket,
  } = supportActions;

  const selected = supportTickets.find(
    (ticket) => Number(ticket.id) === Number(supportSelectedTicketId),
  );

  return (
    <>
      <PageHeader eyebrow="ПОМОЩЬ И ПОДДЕРЖКА" title="Техподдержка" subtitle="Задайте вопрос команде Bendor-X и следите за ответами здесь."/>
      {!initData ? <TelegramGate/> : <div className="support-page">
        {selected ? <>
          <button className="pub-back-link support-back-link" onClick={() => {
            setSupportSelectedTicketId(null);
            setSupportReplyDraft('');
          }}>
            <ArrowLeft size={16}/> Все обращения
          </button>
          <section className="support-ticket-hero">
            <div>
              <span className="support-ticket-number">ОБРАЩЕНИЕ №{selected.id}</span>
              <h2>{selected.subject}</h2>
              <p>{supportCategoryLabel(selected.category)}</p>
            </div>
            <span className={'support-status support-status-' + selected.status}>{supportStatusLabel(selected.status)}</span>
          </section>
          <div className="support-conversation">
            {(selected.messages || []).map((message) => (
              <article className={'support-message ' + (message.sender_role === 'staff' ? 'support-message-staff' : 'support-message-user')} key={message.id}>
                <div className="support-message-meta">
                  <b>{message.sender_role === 'staff' ? 'Техподдержка Bendor-X' : 'Вы'}</b>
                  <time>{message.created_at ? new Date(message.created_at).toLocaleString('ru-RU') : ''}</time>
                </div>
                <p>{message.body}</p>
              </article>
            ))}
          </div>
          {['resolved', 'closed'].includes(selected.status) && (
            <div className="support-resolved-note">Обращение отмечено как решённое. Если вопрос остался, отправьте новое сообщение — мы откроем обращение повторно.</div>
          )}
          <form className="support-reply-form" onSubmit={replySupportTicket}>
            <textarea value={supportReplyDraft} onChange={(event) => setSupportReplyDraft(event.target.value)} rows={3} maxLength={4000} placeholder="Напишите сообщение или уточнение…"/>
            <div>
              <small>{supportReplyDraft.length}/4000</small>
              <button className="primary-button" type="submit" disabled={supportSending || supportReplyDraft.trim().length < 2}>
                {supportSending ? <LoaderCircle className="spin" size={15}/> : <Send size={15}/>} Отправить
              </button>
            </div>
          </form>
        </> : <>
          <div className="support-intro-card">
            <span className="support-intro-icon"><Headset size={22}/></span>
            <div><b>Мы на связи</b><p>Опишите проблему или задайте вопрос. Ответ команды появится в этом разделе, а о новом ответе мы дополнительно уведомим Вас.</p></div>
          </div>
          <button className="support-new-button" onClick={() => setSupportCreateOpen(!supportCreateOpen)}>
            <Plus size={17}/>{supportCreateOpen ? 'Скрыть форму' : 'Создать обращение'}
          </button>
          {supportCreateOpen && <form className="support-create-form" onSubmit={createSupportTicket}>
            <label>Тема обращения</label>
            <input value={supportSubject} onChange={(event) => setSupportSubject(event.target.value)} maxLength={120} placeholder="Например: не открывается профиль" required minLength={4}/>
            <label>Категория</label>
            <select value={supportCategory} onChange={(event) => setSupportCategory(event.target.value)}>
              <option value="technical">Техническая проблема</option>
              <option value="account">Аккаунт и вход</option>
              <option value="community">Сообщества и публикации</option>
              <option value="payments">Оплата и продвижение</option>
              <option value="other">Другое</option>
            </select>
            <label>Проблема</label>
            <textarea value={supportMessage} onChange={(event) => setSupportMessage(event.target.value)} rows={5} maxLength={4000} placeholder="Опишите проблему" required minLength={10}/>
            <div className="support-form-footer">
              <small>{supportMessage.length}/4000</small>
              <button className="primary-button" type="submit" disabled={supportSending || supportSubject.trim().length < 4 || supportMessage.trim().length < 10}>
                {supportSending ? <LoaderCircle className="spin" size={15}/> : <Send size={15}/>} Отправить обращение
              </button>
            </div>
          </form>}
          <div className="support-list-heading">
            <h2>Мои обращения</h2>
            <button className="text-action" onClick={() => loadSupportTickets().catch((error) => notify(error.message))}>
              <RefreshCw size={14}/> Обновить
            </button>
          </div>
          {supportLoading ? (
            <div className="loading-state"><LoaderCircle className="spin" size={22}/> Загружаем обращения…</div>
          ) : supportTickets.length ? (
            <div className="support-ticket-list">
              {supportTickets.map((ticket) => (
                <button type="button" className="support-ticket-row" key={ticket.id} onClick={() => openSupportTicket(ticket.id)}>
                  <span className="support-ticket-row-main">
                    <b>{ticket.subject}</b>
                    <small>№{ticket.id} · {supportCategoryLabel(ticket.category)} · {new Date(ticket.updated_at || ticket.created_at).toLocaleDateString('ru-RU')}</small>
                  </span>
                  <span className={'support-status support-status-' + ticket.status}>{supportStatusLabel(ticket.status)}</span>
                  <ChevronRight size={17}/>
                </button>
              ))}
            </div>
          ) : <EmptyState text="Пока обращений нет. Если нужна помощь, создай первое обращение."/>}
        </>}
      </div>}
    </>
  );
}
