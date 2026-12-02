import React from 'react';
import { ChevronRight, ExternalLink, LoaderCircle, Send, X } from 'lucide-react';

export default function PromoPostWizard({ open, setOpen, step, setStep, community, loading, start, chats, chooseChat, chatId, text, setText, publishing, publish, result }) {
  if (!open) return null;
  return (
    <div className="modal-backdrop" onClick={()=>setOpen(false)}>
      <section className="confirm-modal promo-post-modal" onClick={e=>e.stopPropagation()}>
        <button className="modal-close" onClick={()=>setOpen(false)} aria-label="Закрыть"><X size={18}/></button>
        <div className="eyebrow"><Send size={13}/> ПРОДВИЖЕНИЕ СООБЩЕСТВА</div>
        {step === 'intro' && <>
          <h2>Расскажи о своём сообществе!</h2>
          <p>Пригласи подписчиков в Bendor-X, чтобы они нашли твоё сообщество и поддержали его голосами в рейтинге.</p>
          <div className="promo-post-benefit"><b>{community?.title}</b><span>Подготовим готовую публикацию и отправим её в выбранный тобой Telegram-канал или группу.</span></div>
          <div className="queue-detail-actions">
            <button className="approve-button" onClick={start} disabled={loading}>{loading ? <LoaderCircle className="spin" size={15}/> : <Send size={15}/>} Создать пост</button>
            <button className="secondary-button" onClick={()=>setOpen(false)}>Позже</button>
          </div>
        </>}
        {step === 'select' && <>
          <h2>Куда опубликовать пост?</h2>
          <p>Покажем только те группы и каналы, где ты администратор, а у бота есть право публиковать сообщения.</p>
          {loading ? <div className="connected-communities-empty"><LoaderCircle className="spin" size={18}/> Загружаем список…</div>
            : chats.length ? <div className="connected-communities-list promo-post-chat-list">
              {chats.map(chat=><button type="button" key={String(chat.chat_id)} className="connected-community-option" onClick={()=>chooseChat(chat)}>
                <span className="connected-community-avatar">{chat.avatar_url ? <img src={chat.avatar_url} alt="" referrerPolicy="no-referrer"/> : (chat.title || (chat.kind === 'channel' ? 'К' : 'Г')).slice(0,1).toUpperCase()}</span>
                <span className="connected-community-copy"><b>{chat.title}</b><small>{chat.kind === 'channel' ? 'Канал' : 'Группа'}{chat.username ? ' · @'+chat.username : ''}</small></span><ChevronRight size={17}/>
              </button>)}
            </div> : <div className="connected-communities-empty">Подходящих сообществ пока нет. Добавь бота в свою группу или канал и выдай ему право публиковать сообщения.</div>}
          <div className="queue-detail-actions"><button className="secondary-button" onClick={()=>setStep('intro')}>Назад</button><button className="secondary-button" onClick={()=>setOpen(false)}>Закрыть</button></div>
        </>}
        {step === 'preview' && <>
          <h2>Проверь публикацию</h2>
          <p>Пост будет отправлен в выбранное сообщество. При желании измени текст перед отправкой.</p>
          <textarea className="promo-post-textarea" rows={9} maxLength={3000} value={text} onChange={e=>setText(e.target.value)} />
          <div className="promo-post-selected">Публикация в: {chats.find(chat=>String(chat.chat_id)===chatId)?.title || 'выбранном сообществе'}</div>
          <div className="queue-detail-actions">
            <button className="secondary-button" onClick={()=>setStep('select')}>Назад</button>
            <button className="approve-button" disabled={!text.trim() || publishing} onClick={publish}>{publishing ? <LoaderCircle className="spin" size={15}/> : <Send size={15}/>} Опубликовать</button>
          </div>
        </>}
        {step === 'done' && <>
          <h2>Пост опубликован!</h2>
          <p>Готово — публикация отправлена в выбранное Telegram-сообщество.</p>
          <div className="promo-post-benefit"><b>{result?.chat_title || 'Публикация отправлена'}</b><span>Теперь подписчики смогут перейти в Bendor-X и поддержать твоё сообщество.</span></div>
          <div className="queue-detail-actions">
            {result?.message_url && <a className="approve-button" href={result.message_url} target="_blank" rel="noreferrer">Посмотреть пост <ExternalLink size={15}/></a>}
            <button className="secondary-button" onClick={()=>setOpen(false)}>Готово</button>
          </div>
        </>}
      </section>
    </div>
  );
}
