import { Search, ShieldCheck, ExternalLink, LogIn, ArrowRight } from 'lucide-react';

export function BootLoader() {
  const letters = ['B', 'E', 'N', 'D', 'O', 'R', '-', 'X'];
  return (
    <div className="boot-loader" role="status" aria-label="Загрузка Bendor-X">
      <div className="boot-brand">
        <div className="boot-loader-wordmark" aria-label="BENDOR-X">
          {letters.map((letter, index) => (
            <span key={index} className={index === 0 ? 'boot-letter-b' : undefined} style={{'--letter-index': index}}>
              {letter}
              {index === 0 && <svg className="boot-santa-hat" viewBox="0 0 54 34" aria-hidden="true">
                <path d="M5 25C10 12 23 3 39 5c-1 7 2 12 9 16-12 5-28 7-43 4Z" fill="#d92f3d" stroke="#a91e2c" strokeWidth="1.4" strokeLinejoin="round"/>
                <path d="M5 24c12 4 29 3 43-3l2 6c-13 7-32 8-46 2Z" fill="#fff7ed" stroke="#e8dfd6" strokeWidth="1"/>
                <circle cx="40" cy="5" r="5" fill="#fffaf2" stroke="#e8dfd6" strokeWidth="1"/>
              </svg>}
            </span>
          ))}
        </div>
        <div className="boot-loader-tagline">Продвигай.Находи.Расти.</div>
      </div>
      <div className="boot-loader-track" aria-hidden="true"><span /></div>
    </div>
  );
}

export function EmptyState({ text }) { return <div className="empty-state"><span><Search size={22}/></span><p>{text}</p></div>; }
export function Metric({ icon: Icon, value, label }) { return <div className="metric"><span><Icon size={16}/></span><b>{value}</b><small>{label}</small></div>; }
export function SubscriptionGate({ onCheck, checking, reason, error }) {
  const needsTelegram = reason === 'telegram';
  return (
    <section style={{minHeight:'58vh',display:'grid',placeItems:'center',padding:'24px 18px'}}>
      <div style={{width:'100%',maxWidth:430,padding:26,borderRadius:24,background:'linear-gradient(145deg,#1b1d29,#12141c)',border:'1px solid rgba(157,130,255,.28)',boxShadow:'0 24px 70px rgba(0,0,0,.35)',textAlign:'center'}}>
        <div style={{width:68,height:68,margin:'0 auto 18px',display:'grid',placeItems:'center',borderRadius:22,background:'rgba(130,98,255,.16)',color:'#b9a5ff'}}><ShieldCheck size={34}/></div>
        <div style={{fontSize:11,fontWeight:800,letterSpacing:2,color:'#a995ff',marginBottom:9}}>BENDOR-X · ДОСТУП</div>
        <h2 style={{fontSize:24,lineHeight:1.2,margin:'0 0 10px',color:'#fff'}}>Подпишись на наш канал</h2>
        <p style={{fontSize:14,lineHeight:1.6,color:'#aeb0c0',margin:'0 0 22px'}}>Чтобы пользоваться Bendor-X, подпишись на официальный канал и нажми кнопку проверки.</p>
        <a href="https://t.me/BendorX" target="_blank" rel="noreferrer" style={{display:'flex',justifyContent:'center',alignItems:'center',gap:9,width:'100%',boxSizing:'border-box',padding:'14px 18px',borderRadius:14,background:'linear-gradient(100deg,#7657e8,#9b70ff)',color:'#fff',fontWeight:800,textDecoration:'none',marginBottom:11}}><ExternalLink size={17}/> Подписаться на @BendorX</a>
        <button type="button" onClick={onCheck} disabled={checking || needsTelegram} style={{width:'100%',padding:'14px 18px',borderRadius:14,border:'1px solid rgba(255,255,255,.14)',background:'rgba(255,255,255,.06)',color:'#fff',fontWeight:750,opacity:checking || needsTelegram ? .55 : 1,cursor:checking || needsTelegram ? 'default' : 'pointer'}}>{checking ? 'Проверяем подписку…' : 'Я подписался — проверить'}</button>
        {needsTelegram && <p style={{fontSize:12,color:'#f0c879',margin:'14px 0 0'}}>Открой приложение через Telegram-бота, чтобы проверить аккаунт.</p>}
        {error && <p style={{fontSize:12,color:'#ff9a9a',margin:'12px 0 0'}}>{error}</p>}
      </div>
    </section>
  );
}

export function TelegramGate() {
  const webApp = window.Telegram?.WebApp;
  const hashHasLaunchData = window.location.hash.includes('tgWebAppData');
  const queryHasLaunchData = new URLSearchParams(window.location.search).has('tgWebAppData');
  return <div className="telegram-gate">
    <span><LogIn size={25}/></span><h3>Открой Bendor-X в Telegram</h3>
    <p>Для голосования, избранного, публикаций и профиля нужна подтверждённая авторизация Telegram.</p>
    <a href="https://t.me/BendorX_bot" target="_blank" rel="noreferrer">Перейти к боту <ArrowRight size={15}/></a>
    <div style={{marginTop:16,padding:12,borderRadius:10,background:'rgba(255,255,255,.05)',textAlign:'left',fontSize:12,lineHeight:1.8}}>
      <b>Диагностика запуска (без личных данных)</b><br/>
      Telegram SDK: {window.Telegram ? 'подключён' : 'не найден'}<br/>
      WebApp: {webApp ? 'доступен' : 'не найден'}<br/>
      initData: {webApp?.initData ? 'получен' : 'пустой'} (длина: {webApp?.initData?.length || 0})<br/>
      Данные пользователя: {webApp?.initDataUnsafe?.user ? 'получены' : 'не получены'}<br/>
      Параметры запуска в адресе: {hashHasLaunchData || queryHasLaunchData ? 'есть' : 'не обнаружены'}<br/>
      Платформа: {webApp?.platform || 'не определена'} · Версия: {webApp?.version || 'не определена'}
    </div>
  </div>;
}
