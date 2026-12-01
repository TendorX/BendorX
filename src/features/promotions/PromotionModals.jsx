import { Send, LoaderCircle, ChevronRight, X, ExternalLink, Star } from 'lucide-react';
import { TelegramGate } from '../../components/common/AppOverlays.jsx';

export default function PromotionModals({ promoPostOpen, setPromoPostOpen, promoPostStep, promoPostCommunity, promoPostLoading, startPromoPost, promoPostChats, choosePromoPostChat, promoPostText, setPromoPostText, promoPostChatId, promoPostPublishing, publishPromoPost, promoPostResult, promotionOpen, setPromotionOpen, initData, promotionCommunityId, setPromotionCommunityId, myCommunities, promotionDuration, setPromotionDuration, promotionPurchasing, startPromotionPurchase }) {
  return (
    <>
      {promoPostOpen && <div className="modal-backdrop" onClick={()=>setPromoPostOpen(false)}>
              <section className="confirm-modal promo-post-modal" onClick={(e)=>e.stopPropagation()}>
                <button className="modal-close" onClick={()=>setPromoPostOpen(false)} aria-label="Закрыть"><X size={18}/></button>
                <div className="eyebrow"><Send size={13}/> ПРОДВИЖЕНИЕ СООБЩЕСТВА</div>
                {promoPostStep === 'intro' && <>
                  <h2>Расскажи о своём сообществе!</h2>
                  <p>Пригласи подписчиков в Bendor-X, чтобы они нашли твоё сообщество и поддержали его голосами в рейтинге.</p>
                  <div className="promo-post-benefit"><b>{promoPostCommunity?.title}</b><span>Подготовим готовую публикацию и отправим её в выбранный тобой Telegram-канал или группу.</span></div>
                  <div className="queue-detail-actions">
                    <button className="approve-button" onClick={startPromoPost} disabled={promoPostLoading}>{promoPostLoading ? <LoaderCircle className="spin" size={15}/> : <Send size={15}/>} Создать пост</button>
                    <button className="secondary-button" onClick={()=>setPromoPostOpen(false)}>Позже</button>
                  </div>
                </>}
                {promoPostStep === 'select' && <>
                  <h2>Куда опубликовать пост?</h2>
                  <p>Покажем только те группы и каналы, где ты администратор, а у бота есть право публиковать сообщения.</p>
                  {promoPostLoading ? <div className="connected-communities-empty"><LoaderCircle className="spin" size={18}/> Загружаем список…</div>
                    : promoPostChats.length ? <div className="connected-communities-list promo-post-chat-list">
                      {promoPostChats.map(chat=><button type="button" key={String(chat.chat_id)} className="connected-community-option" onClick={()=>choosePromoPostChat(chat)}>
                        <span className="connected-community-avatar">{chat.avatar_url ? <img src={chat.avatar_url} alt="" referrerPolicy="no-referrer"/> : (chat.title || (chat.kind === 'channel' ? 'К' : 'Г')).slice(0,1).toUpperCase()}</span>
                        <span className="connected-community-copy"><b>{chat.title}</b><small>{chat.kind === 'channel' ? 'Канал' : 'Группа'}{chat.username ? ' · @'+chat.username : ''}</small></span><ChevronRight size={17}/>
                      </button>)}
                    </div> : <div className="connected-communities-empty">Подходящих сообществ пока нет. Добавь бота в свою группу или канал и выдай ему право публиковать сообщения.</div>}
                  <div className="queue-detail-actions"><button className="secondary-button" onClick={()=>setPromoPostStep('intro')}>Назад</button><button className="secondary-button" onClick={()=>setPromoPostOpen(false)}>Закрыть</button></div>
                </>}
                {promoPostStep === 'preview' && <>
                  <h2>Проверь публикацию</h2>
                  <p>Пост будет отправлен в выбранное сообщество. При желании измени текст перед отправкой.</p>
                  <textarea className="promo-post-textarea" rows={9} maxLength={3000} value={promoPostText} onChange={e=>setPromoPostText(e.target.value)} />
                  <div className="promo-post-selected">Публикация в: {promoPostChats.find(chat=>String(chat.chat_id)===promoPostChatId)?.title || 'выбранном сообществе'}</div>
                  <div className="queue-detail-actions">
                    <button className="secondary-button" onClick={()=>setPromoPostStep('select')}>Назад</button>
                    <button className="approve-button" disabled={!promoPostText.trim() || promoPostPublishing} onClick={publishPromoPost}>{promoPostPublishing ? <LoaderCircle className="spin" size={15}/> : <Send size={15}/>} Опубликовать</button>
                  </div>
                </>}
                {promoPostStep === 'done' && <>
                  <h2>Пост опубликован!</h2>
                  <p>Готово — публикация отправлена в выбранное Telegram-сообщество.</p>
                  <div className="promo-post-benefit"><b>{promoPostResult?.chat_title || 'Публикация отправлена'}</b><span>Теперь подписчики смогут перейти в Bendor-X и поддержать твоё сообщество.</span></div>
                  <div className="queue-detail-actions">
                    {promoPostResult?.message_url && <a className="approve-button" href={promoPostResult.message_url} target="_blank" rel="noreferrer">Посмотреть пост <ExternalLink size={15}/></a>}
                    <button className="secondary-button" onClick={()=>setPromoPostOpen(false)}>Готово</button>
                  </div>
                </>}
              </section>
            </div>}
            {promotionOpen && <div className="modal-backdrop" onClick={()=>setPromotionOpen(false)}>
              <section className="promotion-modal" onClick={(e)=>e.stopPropagation()}>
                <button className="modal-close" onClick={()=>setPromotionOpen(false)} aria-label="Закрыть"><X size={18}/></button>
                <div className="eyebrow"><Star size={13}/> ПРОДВИЖЕНИЕ ЗА TELEGRAM STARS</div>
                <h2>Разместить баннер на главной</h2>
                <p className="promotion-modal-copy">'Выберите своё опубликованное сообщество и срок продвижения.'</p>
                {!initData ? <TelegramGate/> : <>
                  <label>Моё сообщество</label>
                  <select className="promotion-select" value={promotionCommunityId} onChange={(e)=>setPromotionCommunityId(e.target.value)}>
                    <option value="">Выберите опубликованное сообщество</option>
                    {myCommunities.filter(item=>item.status==='approved' && !item.deleted_at).map(item=><option key={item.id} value={item.id}>{item.title}</option>)}
                  </select>
                  <label>Срок размещения</label>
                  <div className="promotion-duration-row">{[['1','1 день','50'],['3','3 дня','120'],['7','7 дней','250']].map(([value,label,price])=><button type="button" key={value} className={promotionDuration===value?'active':''} onClick={()=>setPromotionDuration(value)}><span>{label}</span><b>{price} ⭐</b></button>)}</div>
                  {!myCommunities.some(item=>item.status==='approved' && !item.deleted_at) && <p className="promotion-modal-copy">Сначала добавьте сообщество и дождитесь одобрения модератора. После этого оно появится здесь.</p>}
                  <button className="primary-button full" onClick={startPromotionPurchase} disabled={promotionPurchasing || !promotionCommunityId || !myCommunities.some(item=>Number(item.id)===Number(promotionCommunityId) && item.status==='approved' && !item.deleted_at)}>{promotionPurchasing ? 'Создаём счёт…' : <>Оплатить {({1:50,3:120,7:250})[Number(promotionDuration)]} <Star size={15} fill="currentColor"/></>}</button>
                </>}
              </section>
            </div>}
    </>
  );
}
