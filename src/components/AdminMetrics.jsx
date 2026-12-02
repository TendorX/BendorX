import React from 'react';

export default function AdminMetrics({ stats, fmt }) {
  return (
    <div className="metric-grid admin-metrics">
      {[['Пользователи', stats?.users], ['Онлайн 24 ч.', stats?.active24h], ['На модерации', stats?.pending], ['Голосов', stats?.votes]].map(([label, value]) => (
        <div className="admin-stat" key={label}><b>{fmt(value)}</b><small>{label}</small></div>
      ))}
    </div>
  );
}
