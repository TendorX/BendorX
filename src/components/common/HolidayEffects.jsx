import React, { memo, useEffect, useState } from 'react';

const flakes = Array.from({ length: 20 }, (_, index) => ({
  left: `${(index * 37 + 11) % 100}%`,
  delay: `${-((index * 7) % 24)}s`,
  duration: `${18 + ((index * 13) % 17)}s`,
  size: `${10 + ((index * 5) % 11)}px`,
  drift: `${((index * 19) % 90) - 45}px`,
  rotate: `${(index * 31) % 360}deg`,
}));

function Snowflake() {
  return (
    <svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <path d="M12 2v20M3.34 7l17.32 10M3.34 17 20.66 7" />
      <path d="m8.5 4 3.5 2 3.5-2M8.5 20l3.5-2 3.5 2M4.2 10.2l3.8-.2 1.1-3.5M18.8 13.8l-3.8.2-1.1 3.5M4.2 13.8l3.8.2 1.1 3.5M18.8 10.2l-3.8-.2-1.1-3.5" />
    </svg>
  );
}

function HolidayEffects() {
  const [isPageVisible, setIsPageVisible] = useState(true);

  useEffect(() => {
    const syncVisibility = () => {
      setIsPageVisible(document.visibilityState === 'visible');
    };

    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => document.removeEventListener('visibilitychange', syncVisibility);
  }, []);

  return (
    <div className={`holiday-effects${isPageVisible ? '' : ' is-paused'}`} aria-hidden="true">
      <div className="holiday-snow">
        {flakes.map((flake, index) => (
          <span
            className="holiday-snowflake"
            key={index}
            style={{
              left: flake.left,
              width: flake.size,
              height: flake.size,
              animationDelay: flake.delay,
              animationDuration: flake.duration,
              '--snow-drift': flake.drift,
              '--snow-rotate': flake.rotate,
            }}
          >
            <Snowflake />
          </span>
        ))}
      </div>
    </div>
  );
}

export default memo(HolidayEffects);
