import {
  Check,
  ChevronDown,
  ChevronRight,
  Grid2X2,
  ImagePlus,
  List,
  LoaderCircle,
  RefreshCw,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { TelegramGate } from '../../components/common/AppOverlays.jsx';

export default function AddCommunityPage({
  PageHeader,
  initData,
  add,
  setAdd,
  categories,
  addCategoriesOpen,
  setAddCategoriesOpen,
  connectedCommunities,
  connectedCommunitiesOpen,
  setConnectedCommunitiesOpen,
  connectedCommunitiesLoading,
  loadConnectedCommunities,
  selectConnectedCommunity,
  privateCommunityChatId,
  setConnectedCommunityChatId,
  fetchingTelegramInfo,
  setFetchingTelegramInfo,
  telegramInfoLoaded,
  setTelegramInfoLoaded,
  telegramAvatarLoaded,
  setTelegramAvatarLoaded,
  telegramPreviewRequestRef,
  fetchTelegramInfo,
  parseTelegramLink,
  imagePreview,
  setImageFile,
  setImagePreview,
  submitting,
  submitCommunity,
  fmt,
}) {
  const visibleCategories = (categories || []).filter((item) => add.kind === 'bot' ? String(item.slug || '').startsWith('bot-') : !String(item.slug || '').startsWith('bot-'));

  return (
    <>
      <PageHeader eyebrow="РАСШИРЯЙ АУДИТОРИЮ" title="Добавить сообщество" subtitle="Отправь заявку. После проверки модератором публикация появится в каталоге."/>
      {!initData ? <TelegramGate/> : <form className="form-panel" onSubmit={submitCommunity}>
        <div className="form-section-title"><div><b>Основная информация</b><small>Расскажи о своём сообществе</small></div></div>
        <div className="connected-communities-picker">
          <button type="button" className="connected-communities-trigger" onClick={loadConnectedCommunities} disabled={connectedCommunitiesLoading}>
            {connectedCommunitiesLoading ? <LoaderCircle className="spin" size={17}/> : <List size={17}/>}
            Выбрать из списка своих сообществ
            <ChevronRight size={16}/>
          </button>
          {connectedCommunitiesOpen && <div className="connected-communities-panel">
            <div className="connected-communities-head">
              <b>Мои сообщества в Telegram</b>
              <button type="button" onClick={()=>setConnectedCommunitiesOpen(false)} aria-label="Закрыть список"><X size={16}/></button>
            </div>
            {connectedCommunitiesLoading ? <div className="connected-communities-empty"><LoaderCircle className="spin" size={18}/> Проверяем подключённые сообщества…</div>
              : connectedCommunities.length ? <div className="connected-communities-list">
                {connectedCommunities.map(item => <button type="button" key={String(item.chat_id)} className="connected-community-option" disabled={item.status !== 'ready'} onClick={()=>selectConnectedCommunity(item)}>
                  <span className="connected-community-avatar">{item.avatar_url ? <img src={item.avatar_url} alt="" referrerPolicy="no-referrer"/> : (item.title || '?').slice(0,1).toUpperCase()}</span>
                  <span className="connected-community-copy"><b>{item.title || 'Без названия'}</b><small>{item.status === 'ready' ? (item.kind === 'channel' ? 'Канал' : 'Группа') + (item.username ? ' · @' + item.username : ' · Закрытое сообщество — нужна ссылка-приглашение') : item.status === 'bot_needs_admin' ? 'Нужно выдать боту права администратора' : 'Не удалось проверить права'}</small></span>
                  {item.status === 'ready' ? <Check size={17}/> : <ShieldCheck size={17}/>}
                </button>)}
              </div> : <div className="connected-communities-empty">Пока нет подключённых сообществ. Добавь бота Bendor-X в свою группу или канал и выдай ему права администратора. Если бот уже был добавлен раньше, удали его и добавь снова, чтобы Telegram передал событие подключения.</div>}
            <small className="connected-communities-note">В списке отображаются сообщества, которые бот обнаружил и где Telegram подтвердил твои права администратора. Для закрытого сообщества после выбора вставь пригласительную ссылку t.me/+… — она будет использоваться для перехода из каталога.</small>
          </div>}
        </div>
        <label>Тип сообщества</label><div className="choice-row"><button type="button" className={add.kind === 'channel' ? 'chosen' : ''} onClick={() => setAdd(current=>({...current,kind:'channel',category_ids:[]}))}>Канал</button><button type="button" className={add.kind === 'group' ? 'chosen' : ''} onClick={() => setAdd(current=>({...current,kind:'group',category_ids:[]}))}>Группа / чат</button><button type="button" className={add.kind === 'bot' ? 'chosen' : ''} onClick={() => {setConnectedCommunityChatId('');setAdd(current=>({...current,kind:'bot',category_ids:[]}));}}>Бот</button></div>
        <label>Ссылка Telegram</label>
        <div className="telegram-link-loader">
          <input required value={add.link} onChange={(e) => {
            telegramPreviewRequestRef.current += 1;
            setFetchingTelegramInfo(false);
            setTelegramInfoLoaded(false);
            if (!privateCommunityChatId) setConnectedCommunityChatId('');
            setAdd(current => ({...current,link:e.target.value,title:telegramInfoLoaded?'':current.title,description:telegramInfoLoaded?'':current.description}));
            if (telegramAvatarLoaded) { setImageFile(null); setImagePreview(''); setTelegramAvatarLoaded(false); }
          }} placeholder={add.kind === 'bot' ? "https://t.me/your_bot или @username" : "https://t.me/your_channel или @username"}/>
          <button type="button" className="telegram-fetch-button" onClick={() => fetchTelegramInfo(add.link)} disabled={fetchingTelegramInfo || !parseTelegramLink(add.link)}>
            {fetchingTelegramInfo ? <LoaderCircle className="spin" size={16}/> : <RefreshCw size={16}/>}
            {fetchingTelegramInfo ? 'Загружаем' : 'Повторить'}
          </button>
        </div>
        {add.kind === 'bot' && <small className="field-hint">Username Telegram-бота должен заканчиваться на <b>bot</b>, например @MyExampleBot. Бот должен быть публичным.</small>}
        {privateCommunityChatId && <small className="telegram-info-success"><ShieldCheck size={13}/> Закрытая группа выбрана. Убедись, что указана её действующая пригласительная ссылка.</small>}
        {fetchingTelegramInfo && <small className="telegram-info-success"><LoaderCircle className="spin" size={13}/> Ссылка распознана — автоматически загружаем данные Telegram…</small>}
        {telegramInfoLoaded && <small className="telegram-info-success"><Check size={13}/> Данные Telegram загружены автоматически — поля ниже можно редактировать.</small>}
        <label>Ссылка на сайт <small>(необязательно)</small></label>
        <input type="url" inputMode="url" value={add.website_url} onChange={(e)=>setAdd(current=>({...current,website_url:e.target.value}))} placeholder="https://example.com"/>
        <small className="field-hint">Добавьте сайт или партнёрскую ссылку. После публикации появится отдельная кнопка «Открыть сайт».</small>
        <label>Название</label><input required minLength={2} maxLength={80} value={add.title} onChange={(e) => setAdd({...add,title:e.target.value})} placeholder="Название канала или группы"/>
        <label>Категории <small>от 1 до 3 · выбрано {add.category_ids.length}/3</small></label>
        <div className="add-category-selector">
          <button type="button" className={`add-category-trigger ${addCategoriesOpen ? 'is-open' : ''}`} aria-expanded={addCategoriesOpen} onClick={()=>setAddCategoriesOpen(open=>!open)}>
            <span className="add-category-trigger-icon"><Grid2X2 size={18}/></span>
            <span className="add-category-trigger-copy">
              <b>{add.category_ids.length ? 'Категории выбраны' : 'Выбрать категории'}</b>
              <small>{add.category_ids.length ? visibleCategories.filter(c=>add.category_ids.includes(Number(c.id))).map(c=>c.title).join(' · ') : 'Нажми, чтобы открыть список'}</small>
            </span>
            <span className="add-category-trigger-count">{add.category_ids.length}/3</span>
            <ChevronDown className="add-category-trigger-chevron" size={18}/>
          </button>
          {addCategoriesOpen && <div className="category-grid add-category-grid" role="group" aria-label="Выбор до трёх категорий">
            {visibleCategories.map((c,index)=>{
              const selected = add.category_ids.includes(Number(c.id));
              const limitReached = add.category_ids.length >= 3 && !selected;
              return <button type="button" key={c.id} disabled={limitReached} className={`category-tile ${selected?'category-tile-active':''}`} aria-pressed={selected} onClick={()=>setAdd(current=>({...current,category_ids:selected?current.category_ids.filter(id=>id!==Number(c.id)):[...current.category_ids,Number(c.id)]}))}>
                <span className={`category-symbol tone-${index%6}`}>{c.icon || '✦'}</span>
                <span><b>{c.title}</b>{!['покупки и скидки','технологии'].includes(String(c.title || '').trim().toLocaleLowerCase('ru')) && <small>{fmt(c.groups)} {add.kind === 'bot' ? 'ботов' : 'сообществ'}</small>}</span>
                {selected ? <Check size={17}/> : <ChevronRight size={16}/>}
              </button>;
            })}
          </div>}
        </div>
        {!add.category_ids.length && <small className="add-category-hint">Выбери минимум одну категорию. Можно выбрать до трёх.</small>}
        <label>Оформление карточки</label>
        <div className="auto-card-note">Цвета и фон будут автоматически подстраиваться под фотографию сообщества.</div>
        <div className={`card-live-preview card-theme-${add.card_theme} ${imagePreview ? 'community-card-art' : ''}`} style={imagePreview ? {'--community-art': `url("${imagePreview}")`} : undefined}>
          <div className="card-preview-content"><small>АВТОМАТИЧЕСКОЕ ОФОРМЛЕНИЕ</small><b>{add.title.trim() || 'Название твоего канала'}</b><span>{add.description.trim() || 'Фон будет создан из фотографии сообщества'}</span></div>
        </div>        <label>Описание <small>до 500 символов</small></label><textarea rows={4} maxLength={500} value={add.description} onChange={(e) => setAdd({...add,description:e.target.value})} placeholder="Чем полезно ваше сообщество?"/>
        <label>Теги <small>через запятую, максимум 5</small></label><input value={add.tags} onChange={(e) => setAdd({...add,tags:e.target.value})} placeholder="Новости, технологии, обучение"/>
        <div className="upload-box"><div className="upload-preview">{imagePreview ? <img src={imagePreview} alt="Предпросмотр"/> : <ImagePlus size={24}/>}</div><div><b>Аватар сообщества</b><small>{telegramAvatarLoaded ? 'Загружен из Telegram · можно заменить вручную' : 'Необязательно · JPG, PNG или WebP · до 8 МБ'}</small><label className="upload-link">Выбрать изображение<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e)=>{const f=e.target.files?.[0];if(!f)return;setImageFile(f);setImagePreview(URL.createObjectURL(f));setTelegramAvatarLoaded(false);}}/></label></div></div>
        <button className="primary-button full" disabled={submitting}>{submitting ? <LoaderCircle className="spin" size={17}/> : <Send size={16}/>} Отправить на модерацию</button>
      </form>}
    </>
  );
}
