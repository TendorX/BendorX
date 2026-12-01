import { ArrowRight, Check, ChevronRight, Grid2X2, Search, X } from 'lucide-react';
import CommunityCard from '../communities/components/CommunityCard.jsx';
import { EmptyState } from '../../../components/common/AppOverlays.jsx';
import { fmt } from '../../../utils/telegram.js';

export default function CatalogPage({
  PageHeader,
  categories,
  categoryCountLabel,
  category,
  onSelectCategory,
  filteredCategories,
  categoryLabel,
  query,
  onQueryChange,
  onSearchSubmit,
  onSearchClick,
  filtered,
  communityCardProps,
}) {
  return (
    <>
      <PageHeader eyebrow="ПОИСК ПО ТЕМАМ И СООБЩЕСТВАМ" title="Категории" subtitle="Выбери интересующую тему — сообщества откроются сразу."/>
      <div className="categories-picker-head">
        <div><span className="eyebrow">ТЕМАТИКИ</span><h2>Что тебя интересует?</h2></div>
        <span className="categories-picker-count">{categories.length} {categoryCountLabel(categories.length)}</span>
      </div>
      <div className="categories-page-grid">
        <button className={`category-list-item ${category==='all'?'category-list-item-active':''}`} aria-pressed={category==='all'} onClick={()=>onSelectCategory('all')}>
          <span className="category-symbol"><Grid2X2 size={17}/></span>
          <span className="category-list-copy"><b>Все сообщества</b><small>{fmt(categories.reduce((sum,item)=>sum+Number(item.groups||0),0))} сообществ</small></span>
          {category==='all' ? <Check size={18}/> : <ChevronRight size={17}/>}
        </button>
        {filteredCategories.map((item,index)=>(
          <button className={`category-list-item ${category===String(item.id)?'category-list-item-active':''}`} key={item.id} aria-pressed={category===String(item.id)} onClick={()=>onSelectCategory(String(item.id))}>
            <span className={`category-symbol tone-${index%6}`}>{item.icon || '✦'}</span>
            <span className="category-list-copy"><b>{item.title}</b><small>{fmt(item.groups)} сообществ</small></span>
            {category===String(item.id) ? <Check size={18}/> : <ChevronRight size={17}/>}
          </button>
        ))}
      </div>
      <div id="catalog-results" className="categories-results-anchor">
        <div className="section-head categories-community-heading">
          <div><div className="eyebrow">РЕЗУЛЬТАТЫ</div><h2>{category==='all'?'Все сообщества':categoryLabel(category)}</h2></div>
          {category!=='all' && <button className="text-action" onClick={()=>onSelectCategory('all')}>Все категории <X size={14}/></button>}
        </div>
        <div className="search-box">
          <Search size={18}/>
          <input value={query} onChange={(event)=>onQueryChange(event.target.value)} onKeyDown={(event)=>event.key==='Enter'&&onSearchSubmit(event.target.value)} placeholder="Поиск сообществ, каналов и @username"/>
          <button onClick={onSearchClick}><ArrowRight size={17}/></button>
        </div>
        {filtered.length ? <div className="community-list categories-community-list">{filtered.map(item=><CommunityCard {...communityCardProps} key={item.id} item={item}/>)}</div> : <EmptyState text="Сообщества не найдены. Попробуй другую категорию или поисковый запрос."/>}
      </div>
    </>
  );
}
