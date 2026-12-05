import React, { useEffect, useMemo, useState } from 'react';

const PHRASES = [
  'Хо-хо-хо! Пусть в Bendor-X сегодня найдётся что-то волшебное! 🎁',
  'Самое время загадать желание! ✨',
  'Пусть новый год принесёт больше радости и новых открытий!',
  'Снежного настроения и отличных находок! ❄️',
  'Пусть все хорошие планы обязательно сбудутся!',
  'Не забудь улыбнуться — праздник уже близко! 🎄',
  'Желаю побольше приятных сюрпризов в новом году!',
  'Хо-хо-хо! Заглядывай в Bendor-X за новыми открытиями!'
];

function daysUntilNewYear() {
  const now = new Date();
  const next = new Date(now.getFullYear() + 1, 0, 1);
  return Math.max(0, Math.ceil((next - now) / 86400000));
}

export default function HolidayEffects() {
  const [santa, setSanta] = useState(null);
  const snowflakes = useMemo(() => Array.from({ length: 28 }, (_, i) => ({
    left: (i * 37 + 11) % 100,
    delay: -((i * 1.73) % 16),
    duration: 12 + ((i * 7) % 11),
    size: 2 + (i % 3)
  })), []);

  useEffect(() => {
    let phraseIndex = 0;
    const showSanta = () => {
      const countdown = Math.random() < 0.32;
      const side = Math.random() < 0.5 ? 'left' : 'right';
      const top = 16 + Math.floor(Math.random() * 58);
      const message = countdown
        ? `До Нового года осталось ${daysUntilNewYear()} дн.! 🎄`
        : PHRASES[(phraseIndex++ + Math.floor(Math.random() * PHRASES.length)) % PHRASES.length];
      setSanta({ side, top, message, key: Date.now() });
      window.setTimeout(() => setSanta(null), 4400);
    };
    const first = window.setTimeout(showSanta, 1800);
    const interval = window.setInterval(showSanta, 7000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(interval);
    };
  }, []);

  return (
    <div className="holiday-effects" aria-hidden="true">
      <div className="holiday-garland"><span>✦</span><i>●</i><b>✧</b><i>●</i><span>✦</span><i>●</i><b>✧</b><i>●</i><span>✦</span></div>
      <div className="holiday-snow">
        {snowflakes.map((flake, i) => <i key={i} style={{ left: `${flake.left}%`, animationDelay: `${flake.delay}s`, animationDuration: `${flake.duration}s`, width: flake.size, height: flake.size }} />)}
      </div>
      {santa && <div key={santa.key} className={`holiday-santa holiday-santa-${santa.side}`} style={{ top: `${santa.top}%` }}>
        <div className="holiday-santa-bubble">{santa.message}</div>
        <div className="holiday-santa-emoji">🎅</div>
      </div>}
    </div>
  );
}
