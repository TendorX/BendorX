import { ArrowLeft } from 'lucide-react';

export default function PageHeader({ eyebrow, title, subtitle, action, tab, setTab }) {
    const showProfileBack = ['notifications', 'admin', 'support', 'suggestions', 'category-subscriptions', 'profile-publications', 'profile-votes', 'profile-favorites', 'publication-detail'].includes(tab);
    return (
      <div className={`page-heading ${showProfileBack ? 'page-heading-with-back' : ''}`}>
        {showProfileBack && <button className="icon-button page-back-button" aria-label="Назад в профиль" title="Назад в профиль" onClick={() => setTab(tab === 'publication-detail' ? 'profile-publications' : 'profile')}><ArrowLeft size={19}/></button>}
        <div className="page-heading-copy">{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
        {action}
      </div>
    );
}
