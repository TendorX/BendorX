import React, { useMemo } from 'react';

function Snowflake({ className = '', style }) {
  return (
    <svg className={className} style={style} viewBox="0 0 24 24" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2v20M3.34 7l17.32 10M3.34 17 20.66 7" />
        <path d="m9.5 4.5 2.5 2.2 2.5-2.2M9.5 19.5l2.5-2.2 2.5 2.2M4.2 10.1l3.3-.1.1-3.3M16.4 17.3l.1-3.3 3.3-.1M4.2 13.9l3.3.1.1 3.3M16.4 6.7l.1 3.3 3.3.1" />
      </g>
    </svg>
  );
}

export default function HolidayEffects() {
  const flakes = useMemo(() => Array.from({ length:  30 }, (_, i) => ({
    left: (i * 37 + 11) % 100,
    delay: -((i * 1.83) % 19),
    duration: 13 + ((i * 7) % 15),
    size: 9 + ((i * 11) % 13),
    drift: (i % 2 ? 1 : -1) * (12 + (i % 6) * 7),
    opacity: 0.38 + ((i * 13) % 45) / 100,
    rotate: (i * 31) % 90
  })), []);

  return (
    <div className="holiday-effects" aria-hidden="true">
      <div className="holiday-snow">
        {flakes.map((flake, i) => (
          <Snowflake key={i} className="holiday-snowflake" style={{
            left: `${flake.left}%`, width: flake.size, height: flake.size,
            animationDelay: `${flake.delay}s`, animationDuration: `${flake.duration}s`,
            opacity: flake.opacity, '--snow-drift': `${flake.drift}px`,
            '--snow-rotate': `${flake.rotate}deg`
          }}/>
        ))}
      </div>
    </div>
  );
}
