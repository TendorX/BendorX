import React, { useEffect, useMemo, useState } from 'react';

const GREETINGS = [
  'Хо-хо-хо! Пусть сегодня случится что-нибудь хорошее!',
  'Пусть желания находят дорогу к исполнению ✨',
  'Побольше тёплых встреч и приятных открытий!',
  'Уютного вечера и настоящего новогоднего настроения!',
  'Пусть новый год принесёт смелые идеи и удачу!',
  'Не забывай радоваться маленьким чудесам!',
  'Передаю праздничный привет всему Bendor-X!',
  'Самое время добавить немного волшебства в этот день!'
];

const daysUntilNewYear = () => {
  const now = new Date();
  const nextNewYear = new Date(now.getFullYear() + 1, 0, 1);
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(0, Math.ceil((nextNewYear - startToday) / 86400000));
};

function SantaIllustration() {
  return (
    <svg className="holiday-santa-art" viewBox="0 0 112 126" role="presentation">
      <defs>
        <linearGradient id="santaCoat" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#e94c4c"/><stop offset="1" stopColor="#a91f32"/></linearGradient>
        <linearGradient id="santaHat" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#f45b59"/><stop offset="1" stopColor="#bd2639"/></linearGradient>
      </defs>
      <ellipse cx="56" cy="119" rx="39" ry="5" fill="#07110f" opacity=".28"/>
      <path d="M17 119c1-25 13-38 39-38s38 13 39 38H17Z" fill="url(#santaCoat)" stroke="#8f2632" strokeWidth="1.5"/>
      <path d="M27 93c9-7 19-10 29-10s20 3 29 10l-5 8H32l-5-8Z" fill="#fff3df"/>
      <path d="M51 12c-14 1-24 11-25 25l-4 9 13-5c8 5 24 6 36 0l17 6-7-13C79 21 67 11 51 12Z" fill="url(#santaHat)" stroke="#9e2735" strokeWidth="1.5"/>
      <path d="M24 43c16 8 44 8 64 0l-2 12c-17 10-44 10-60 0l-2-12Z" fill="#fff4e5" stroke="#dfd0bc" strokeWidth="1"/>
      <circle cx="83" cy="15" r="10" fill="#fff5e7" stroke="#dfd0bc" strokeWidth="1.2"/>
      <path d="M27 50c-4 8-7 18-4 27 3 7 11 9 18 5l8-10-4-20-18-2Z" fill="#fff2df" stroke="#dfd0bc" strokeWidth="1"/>
      <path d="M29 52c10 6 43 7 55-1l-2 18c-12 13-42 13-53 0V52Z" fill="#fff5e8" stroke="#e1d3c2" strokeWidth="1.2"/>
      <ellipse cx="56" cy="48" rx="28" ry="29" fill="#f3c6a5" stroke="#c58e76" strokeWidth="1"/>
      <path d="M29 44c3-17 15-25 28-25 14 0 24 9 27 24-9-5-17-7-27-7-10 0-19 3-28 8Z" fill="#fff4e7"/>
      <path d="M31 55c-3 15 5 26 15 31l10 3 10-3c11-6 17-17 15-31-7 8-17 11-25 11-9 0-18-3-25-11Z" fill="#fff4e7" stroke="#dfd0bc" strokeWidth="1"/>
      <path d="M39 48c3-3 7-3 10 0M63 48c3-3 7-3 10 0" fill="none" stroke="#65483f" strokeWidth="2" strokeLinecap="round"/>
      <circle cx="45" cy="53" r="2" fill="#302b2a"/><circle cx="68" cy="53" r="2" fill="#302b2a"/>
      <ellipse cx="56" cy="62" rx="5" ry="4" fill="#d88f79"/>
      <path d="M49 70c4 4 10 4 14 0" fill="none" stroke="#a9574f" strokeWidth="2" strokeLinecap="round"/>
      <path d="M34 59c-6-4-10 0-8 7 2 6 8 8 13 4M78 59c6-4 10 0 8 7-2 6-8 8-13 4" fill="#f3c6a5"/>
      <path d="M47 98v21m18-21v21" stroke="#fff1df" strokeWidth="8" strokeLinecap="round"/>
      <path d="M40 118h14m11 0h14" stroke="#242b35" strokeWidth="9" strokeLinecap="round"/>
      <path d="M48 91h16" stroke="#d7a64e" strokeWidth="4" strokeLinecap="round"/>
    </svg>
  );
}

export default function HolidayEffects() {
  const [santa, setSanta] = useState(null);
  const flakes = useMemo(() => Array.from({ length: 22 }, (_, i) => ({
    left: (i * 43 + 7) % 100,
    delay: -((i * 2.17) % 18),
    duration: 16 + ((i * 5) % 13),
    size: i % 5 === 0 ? 3.5 : i % 3 === 0 ? 2.7 : 1.8,
    drift: (i % 2 ? 1 : -1) * (8 + (i % 5) * 5)
  })), []);

  useEffect(() => {
    let phraseCursor = 0;
    let visibleTimer;
    const appear = () => {
      const isCountdown = Math.random() < 0.28;
      const greeting = GREETINGS[phraseCursor++ % GREETINGS.length];
      const side = Math.random() > 0.5 ? 'right' : 'left';
      setSanta({
        side,
        top: 19 + Math.round(Math.random() * 48),
        message: isCountdown ? `До Нового года осталось ${daysUntilNewYear()} ${daysUntilNewYear() === 1 ? 'день' : daysUntilNewYear() < 5 ? 'дня' : 'дней'}!` : greeting,
        countdown: isCountdown,
        id: Date.now()
      });
      window.clearTimeout(visibleTimer);
      visibleTimer = window.setTimeout(() => setSanta(null), 4600);
    };
    const firstTimer = window.setTimeout(appear, 3500);
    const interval = window.setInterval(appear, 7000);
    return () => {
      window.clearTimeout(firstTimer);
      window.clearTimeout(visibleTimer);
      window.clearInterval(interval);
    };
  }, []);

  return (
    <div className="holiday-effects" aria-hidden="true">
      <div className="holiday-garland" aria-hidden="true">
        <svg viewBox="0 0 420 66" preserveAspectRatio="none">
          <path d="M-8 4 C82 68 155 68 210 37 S337 -3 428 31" className="holiday-wire"/>
          {[18,57,98,139,180,221,262,303,344,385].map((x, i) => {
            const y = 9 + Math.sin((x / 420) * Math.PI * 2) * 22 + (x / 420) * 15;
            return <g key={x} transform={`translate(${x} ${y})`}><path d="M0 -7v5" className="holiday-bulb-wire"/><circle r={i % 3 === 0 ? 4.5 : 3.6} className={`holiday-bulb holiday-bulb-${i % 4}`}/><circle cx="-1" cy="-1" r="1.1" fill="#fff" opacity=".8"/></g>;
          })}
        </svg>
      </div>
      <div className="holiday-snow">
        {flakes.map((flake, i) => <i key={i} style={{
          left: `${flake.left}%`, width: flake.size, height: flake.size,
          animationDelay: `${flake.delay}s`, animationDuration: `${flake.duration}s`,
          '--snow-drift': `${flake.drift}px`
        }}/>)}
      </div>
      {santa && <div key={santa.id} className={`holiday-santa holiday-santa-${santa.side}`} style={{ top: `${santa.top}%` }}>
        <div className={`holiday-santa-bubble ${santa.countdown ? 'holiday-countdown' : ''}`}>
          {santa.countdown && <span className="holiday-bubble-eyebrow">ОБРАТНЫЙ ОТСЧЁТ</span>}
          <span>{santa.message}</span>
        </div>
        <div className="holiday-santa-character"><SantaIllustration/><span className="holiday-santa-sparkle">✦</span></div>
      </div>}
    </div>
  );
}
