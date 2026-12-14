import { useEffect, useState, type CSSProperties } from 'react';
import './homepage-snowfall.css';

const SESSION_KEY = 'wlpc-holiday-snowfall-2026';
const DURATION_MS = 4000;
let played = false;

const flakes = Array.from({ length: 23 }, (_, i) => ({
  x: 3 + (i * 29) % 94,
  y: 2 + (i * 47) % 92,
  size: 2 + (i % 4) * 0.7,
  drift: ((i % 5) - 2) * 9,
  fall: 15 + (i * 7) % 27,
  opacity: 0.44 + (i % 4) * 0.10,
}));

export default function HomepageSnowfall() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (motion.matches || played) return;
    try {
      if (sessionStorage.getItem(SESSION_KEY)) return;
    } catch { /* still play once if storage is disabled */ }

    // Let React finish its development-mode effect replay before marking this visit.
    const start = window.requestAnimationFrame(() => {
      played = true;
      try { sessionStorage.setItem(SESSION_KEY, '1'); } catch { /* optional */ }
      setVisible(true);
    });
    const stop = window.setTimeout(() => setVisible(false), DURATION_MS);
    const onMotionChange = () => {
      if (!motion.matches) return;
      window.cancelAnimationFrame(start);
      setVisible(false);
    };
    motion.addEventListener('change', onMotionChange);
    return () => {
      window.cancelAnimationFrame(start);
      window.clearTimeout(stop);
      motion.removeEventListener('change', onMotionChange);
    };
  }, []);

  if (!visible) return null;
  return (
    <div className="homepage-snowfall" aria-hidden="true">
      {flakes.map((flake, index) => (
        <span
          key={index}
          style={{
            left: `${flake.x}%`,
            top: `${flake.y}%`,
            width: flake.size,
            height: flake.size,
            opacity: flake.opacity,
            '--snow-drift': `${flake.drift}px`,
            '--snow-fall': `${flake.fall}vh`,
          } as CSSProperties}
        />
      ))}
    </div>
  );
}
