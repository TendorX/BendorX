import { useEffect, useMemo, useState } from 'react';
import { BellRing, Bot, Users, Check, Save, LoaderCircle, Info } from 'lucide-react';
import { TelegramGate } from '../../components/common/AppOverlays.jsx';

export default function CategorySubscriptionsPage({ PageHeader, initData, categories = [], api, notify }) {
  const [type, setType] = useState('communities');
  const [communityIds, setCommunityIds] = useState([]);
  const [botIds, setBotIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const categoriesReady = Array.isArray(categories) && categories.length > 0;
  const canEdit = !loading && !saving && !loadError && categoriesReady;

  const communityCategories = useMemo(
    () => categories.filter((item) => !String(item.slug || '').startsWith('bot-')),
    [categories]
  );
  const botCategories = useMemo(
    () => categories.filter((item) => String(item.slug || '').startsWith('bot-')),
    [categories]
  );
  const activeCategories = type === 'bots' ? botCategories : communityCategories;
  const selectedIds = type === 'bots' ? botIds : communityIds;

  useEffect(() => {
    let active = true;
    if (!initData) {
      setLoading(false);
      setLoadError(false);
      return;
    }
    setLoading(true);
    setLoadError(false);
    api('category_subscriptions_get')
      .then((result) => {
        if (!active) return;
        setCommunityIds((result?.communities || []).map(Number));
        setBotIds((result?.bots || []).map(Number));
      })
      .catch((error) => {
        if (!active) return;
        setLoadError(true);
        notify(error.message || 'Не удалось загрузить подписки.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [initData, api, notify]);

  const toggleCategory = (id) => {
    if (!canEdit) return;
    const numericId = Number(id);
    const setter = type === 'bots' ? setBotIds : setCommunityIds;
    setter((current) => current.includes(numericId)
      ? current.filter((value) => value !== numericId)
      : [...current, numericId]);
  };

  const save = async () => {
    if (!canEdit) return;
    setSaving(true);
    try {
      await api('category_subscriptions_save', {
        community_category_ids: communityIds,
        bot_category_ids: botIds,
      });
      notify('Подписки на категории сохранены!');
    } catch (error) {
      notify(error.message || 'Не удалось сохранить подписки.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader eyebrow="ПЕРСОНАЛЬНЫЕ УВЕДОМЛЕНИЯ" title="Следить за категориями" subtitle="Выбирай темы — Bendor-X сообщит, когда в них появится новый одобренный проект."/>
      {!initData ? <TelegramGate/> : (
        <div className="category-subscriptions-page">
          <div className="category-subscription-info">
            <Info size={17}/>
            <span>Уведомления приходят в личные сообщения от бота после одобрения новой публикации модератором.</span>
          </div>
          <div className="category-subscription-tabs" role="tablist" aria-label="Тип публикаций">
            <button type="button" className={type === 'communities' ? 'active' : ''} onClick={() => setType('communities')} disabled={!canEdit}><Users size={17}/>Каналы и чаты</button>
            <button type="button" className={type === 'bots' ? 'active' : ''} onClick={() => setType('bots')} disabled={!canEdit}><Bot size={17}/>Боты</button>
          </div>
          <div className="category-subscription-heading">
            <div><b>{type === 'bots' ? 'Категории ботов' : 'Категории каналов и чатов'}</b><small>Выбрано: {selectedIds.length}</small></div>
            <span>{activeCategories.length} тем</span>
          </div>
          {loading ? (
            <div className="category-subscription-loading"><LoaderCircle size={20}/>Загружаем подписки…</div>
          ) : loadError ? (
            <p className="category-subscription-empty">Не удалось загрузить сохранённые подписки. Обновите страницу перед сохранением.</p>
          ) : !categoriesReady ? (
            <p className="category-subscription-empty">Не удалось загрузить список категорий. Обновите страницу перед сохранением.</p>
          ) : activeCategories.length ? (
            <div className="category-subscription-list">
              {activeCategories.map((item) => {
                const checked = selectedIds.includes(Number(item.id));
                return (
                  <button type="button" key={item.id} className={`category-subscription-item ${checked ? 'selected' : ''}`} aria-pressed={checked} onClick={() => toggleCategory(item.id)} disabled={!canEdit}>
                    <span className="category-subscription-icon">{item.icon || (type === 'bots' ? '🤖' : '✦')}</span>
                    <span className="category-subscription-copy"><b>{item.title}</b><small>{type === 'bots' ? 'Новые боты' : 'Новые каналы и чаты'}</small></span>
                    <span className="category-subscription-check">{checked && <Check size={15}/>}</span>
                  </button>
                );
              })}
            </div>
          ) : <p className="category-subscription-empty">В этой группе пока нет категорий.</p>}
          <button type="button" className="primary-button category-subscription-save" onClick={save} disabled={!canEdit}>
            {saving ? <LoaderCircle size={17} className="spin"/> : <Save size={17}/>}
            {saving ? 'Сохраняем…' : 'Сохранить подписки'}
          </button>
          <p className="category-subscription-footnote"><BellRing size={14}/> Чтобы получать сообщения, открой бота @BendorX_bot и нажми «Запустить», если ещё этого не делал.</p>
        </div>
      )}
    </>
  );
}
