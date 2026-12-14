import type { CSSProperties, ReactNode } from 'react';
import type { ParticleShape, Particles } from './calendar';

const SHAPES: Record<Exclude<ParticleShape, 'snow'>, { colors: string[]; draw: (color: string) => ReactNode }> = {
  heart: {
    colors: ['#e8798f', '#d94f6b', '#f2a7b8'],
    draw: color => (
      <path fill={color} d="M12 21s-7.5-4.6-9.6-9.3C.9 8.3 3 4.5 6.6 4.5c2.1 0 3.6 1.2 5.4 3.2 1.8-2 3.3-3.2 5.4-3.2 3.6 0 5.7 3.8 4.2 7.2C19.5 16.4 12 21 12 21z" />
    ),
  },
  clover: {
    colors: ['#3f9c5a', '#5fb36f', '#2f7d47'],
    draw: color => (
      <g fill={color}>
        <circle cx="12" cy="7" r="4.4" />
        <circle cx="7" cy="12.5" r="4.4" />
        <circle cx="17" cy="12.5" r="4.4" />
        <path d="M11.4 12.5h1.4c.3 3.5 1.4 6.5 3.6 9l-1 .8c-2.4-2.7-3.6-6-4-9.8z" />
      </g>
    ),
  },
  leaf: {
    colors: ['#d9822b', '#c4572a', '#e0a83a', '#a8572c'],
    draw: color => (
      <g>
        <path fill={color} d="M4 20C4 10.5 10.5 4 20 4c0 9.5-6.5 16-16 16z" />
        <path d="M4 20 15 9" stroke="rgb(255 255 255 / 45%)" strokeWidth="1.2" />
      </g>
    ),
  },
  confetti: {
    colors: ['#e45b5b', '#f2b134', '#3f9c8f', '#5b7fd6', '#b065c9'],
    draw: color => <rect fill={color} x="5" y="9" width="14" height="6" rx="1" />,
  },
  sparkle: {
    colors: ['#c8102e', '#1f4b7a', '#7da3cf'],
    draw: color => <path fill={color} d="M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2z" />,
  },
};

const crystalArms = [0, 60, 120].map(angle => (
  <g key={angle} transform={`rotate(${angle} 12 12)`}>
    <path d="M12 1.5v21M12 5.5l-2.4-2.4M12 5.5l2.4-2.4M12 18.5l-2.4 2.4M12 18.5l2.4 2.4" />
  </g>
));

/** Every third snowflake is a little crystal; the rest are soft dots. */
const isCrystal = (shape: ParticleShape, i: number) => shape === 'snow' && i % 3 === 1;

function Shape({ shape, index }: { shape: ParticleShape; index: number }) {
  if (shape === 'snow') {
    if (!isCrystal(shape, index)) return null;
    return (
      <svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="#7fa6cf" strokeWidth="1.8" strokeLinecap="round">
        {crystalArms}
      </svg>
    );
  }
  const { colors, draw } = SHAPES[shape];
  return <svg viewBox="0 0 24 24" width="100%" height="100%">{draw(colors[index % colors.length])}</svg>;
}

// Fixed, evenly scattered layout so every visit looks calm and the same.
const screenLayout = Array.from({ length: 46 }, (_, i) => ({
  x: 1 + (i * 29) % 97,
  y: -8 + (i * 47) % 96,
  drift: ((i % 5) - 2) * 9,
  fall: 22 + (i * 7) % 30,
  opacity: 0.6 + (i % 4) * 0.1,
  spin: ((i % 7) - 3) * 40,
  delay: (i * 373) % 2400,
}));

const SCREEN_COUNT: Record<ParticleShape, number> = {
  snow: 46, heart: 20, clover: 20, leaf: 22, confetti: 30, sparkle: 26,
};

function sizeFor(shape: ParticleShape, i: number) {
  if (isCrystal(shape, i)) return 11 + (i % 4) * 2;
  if (shape === 'sparkle') return 13 + (i % 4) * 2;
  return shape === 'snow' ? 4 + (i % 5) * 0.9 : 9 + (i % 4) * 2;
}

/** A few seconds of gentle particles across the whole screen. */
export function ScreenParticles({ particles }: { particles: Particles }) {
  const { shape, motion } = particles;
  const flakes = screenLayout.slice(0, SCREEN_COUNT[shape]);
  return (
    <div className="holiday-screen" aria-hidden="true">
      {flakes.map((flake, i) => {
        const size = sizeFor(shape, i);
        return (
          <span
            key={i}
            className={`holiday-particle holiday-${isCrystal(shape, i) ? 'crystal' : shape} holiday-${motion}`}
            style={{
              left: `${flake.x}%`,
              top: `${flake.y}%`,
              width: size,
              height: size,
              opacity: Math.min(1, shape === 'snow' ? flake.opacity : flake.opacity + 0.1),
              '--dx': `${flake.drift}px`,
              '--dy': `${motion === 'rise' ? -flake.fall : flake.fall}vh`,
              '--spin': shape === 'snow' && !isCrystal(shape, i) ? '0deg' : `${flake.spin}deg`,
              '--delay': `${flake.delay}ms`,
            } as CSSProperties}
          >
            <Shape shape={shape} index={i} />
          </span>
        );
      })}
    </div>
  );
}

const BURST_COUNT = 10;

/** A small puff of particles from one point, e.g. the logo. */
export function BurstParticles({ particles, x, y }: { particles: Particles; x: number; y: number }) {
  const { shape, motion } = particles;
  return (
    <div className="holiday-burst" style={{ left: x, top: y }} aria-hidden="true">
      {Array.from({ length: BURST_COUNT }, (_, i) => {
        const angle = (i / BURST_COUNT) * Math.PI * 2 + 0.3;
        const reach = 26 + (i % 3) * 12;
        const lift = motion === 'rise' ? -40 : motion === 'fall' ? 46 : 0;
        const size = isCrystal(shape, i) ? 10 : shape === 'snow' ? 4 + (i % 3) : 8 + (i % 3) * 2;
        return (
          <span
            key={i}
            className={`holiday-particle holiday-${isCrystal(shape, i) ? 'crystal' : shape}`}
            style={{
              width: size,
              height: size,
              marginLeft: -size / 2,
              marginTop: -size / 2,
              '--dx': `${Math.cos(angle) * reach}px`,
              '--dy': `${Math.sin(angle) * reach * 0.6 + lift + (i % 4) * 6}px`,
              '--spin': `${((i % 5) - 2) * 70}deg`,
            } as CSSProperties}
          >
            <Shape shape={shape} index={i} />
          </span>
        );
      })}
    </div>
  );
}
