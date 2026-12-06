import { useState } from 'react';
import { ArrowRight, Bot, Check, ChevronRight, Grid2X2, Search, Users, X } from 'lucide-react';
import CommunityCard from '../communities/components/CommunityCard.jsx';
import { EmptyState } from '../../components/common/AppOverlays.jsx';
import { fmt } from '../../utils/telegram.js';

export default function CatalogPage({
  PageHeader, categories, catalogTotals, categoryCountLabel, category, onSelectCategory,
  filteredCategories, categoryLabel, query, onQueryChange, onSearchSubmit,
  onSearchClick, filtered, communityCardProps,
}) {
  const [catalogType, setCatalogType] = useState('communities');
  const commonCategories = filteredCategories.filter((item) => !String(item.slug || '').startsWith('bot-'));
  const botCategories = filteredCategories.filter((item) => String(item.slug || '').startsWith('bot-'));
  const activeCategories = catalogType === 'bots' ? botCategories : commonCategories;
  const visibleItems = (filtered || []).filter((item) => {
    const isBot = String(item.kind || '').toLowerCase() === 'bot';
    return catalogType === 'bots' ? isBot : !isBot;
  });
  const switchCatalogType = (nextType) => {
    setCatalogType(nextType);
    onSelectCategory('all', nextType);
  };
  const totalCount = Number(catalogTotals?.[catalogType] || 0);
  const isAll = category === 'all';
  const activeTitle = isAll
    ? (catalogType === 'bots' ? 'Все боты' : 'Все каналы и чаты')
    : categoryLabel(category);

  return (
    <>
      <PageHeader eyebrow="ПОИСК ПО ТЕМАМ И СООБЩЕСТВАМ" title="Категории" subtitle="Выбери раздел и интересующую тему."/>
      <div className="catalog-type-switch" role="tablist" aria-label="Тип публикаций">
        <button type="button" role="tab" aria-selected={catalogType === 'bots'} className={catalogType === 'bots' ? 'catalog-type-tab active' : 'catalog-type-tab'} onClick={() => switchCatalogType('bots')}>
          <Bot size={18}/>Боты
        </button>
        <button type="button" role="tab" aria-selected={catalogType === 'communities'} className={catalogType === 'communities' ? 'catalog-type-tab active' : 'catalog-type-tab'} onClick={() => switchCatalogType('communities')}>
          <Users size={18}/>Каналы / чаты
        </button>
      </div>
      <div className="categories-picker-head">
        <div><span className="eyebrow">ТЕМАТИКИ</span><h2>{catalogType === 'bots' ? 'Категории ботов' : 'Категории каналов и чатов'}</h2></div>
        <span className="categories-picker-count">{activeCategories.length} категорий</span>
      </div>
      <div className="categories-page-grid">
        <button className={`category-list-item ${isAll ? 'category-list-item-active' : ''}`} aria-pressed={isAll} onClick={() => onSelectCategory('all', catalogType)}>
          <span className="category-symbol"><Grid2X2 size={17}/></span>
          <span className="category-list-copy"><b>{catalogType === 'bots' ? 'Все боты' : 'Все каналы и чаты'}</b><small>{fmt(totalCount)} {catalogType === 'bots' ? 'ботов' : 'сообществ'}</small></span>
          {isAll ? <Check size={18}/> : <ChevronRight size={17}/>}
        </button>
        {activeCategories.map((item,index)=>(
          <button className={`category-list-item ${category===String(item.id) ? 'category-list-item-active' : ''}`} key={item.id} aria-pressed={category===String(item.id)} onClick={()=>onSelectCategory(String(item.id), catalogType)}>
            <span className={`category-symbol tone-${index%6}`}>{item.icon || '✦'}</span>
            <span className="category-list-copy"><b>{item.title}</b><small>{fmt(item.groups)} {catalogType === 'bots' ? 'ботов' : 'сообществ'}</small></span>
            {category===String(item.id) ? <Check size={18}/> : <ChevronRight size={17}/>}
          </button>
        ))}
      </div>
      <div id="catalog-results" className="categories-results-anchor">
        <div className="section-head categories-community-heading">
          <div><div className="eyebrow">РЕЗУЛЬТАТЫ</div><h2>{activeTitle}</h2></div>
          {!isAll && <button className="text-action" onClick={()=>onSelectCategory('all', catalogType)}>Все категории <X size={14}/></button>}
        </div>
        <div className="search-box">
          <Search size={18}/>
          <input value={query} onChange={(event)=>onQueryChange(event.target.value)} onKeyDown={(event)=>event.key==='Enter'&&onSearchSubmit(event.target.value, catalogType)} placeholder={catalogType === 'bots' ? 'Поиск ботов и @username' : 'Поиск каналов, чатов и @username'}/>
          <button onClick={() => onSearchClick(catalogType)}><ArrowRight size={17}/></button>
        </div>
        {visibleItems.length
          ? <div className="community-list categories-community-list">{visibleItems.map(item=><CommunityCard {...communityCardProps} key={item.id} item={item}/>)}</div>
          : <EmptyState text={catalogType === 'bots' ? 'Боты не найдены. Попробуй другую категорию или поисковый запрос.' : 'Каналы и чаты не найдены. Попробуй другую категорию или поисковый запрос.'}/>}
      </div>
    </>
  );
}
