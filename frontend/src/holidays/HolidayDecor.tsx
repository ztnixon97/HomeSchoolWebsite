import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import type { HolidayDecor, Particles } from './calendar';
import { BurstParticles, ScreenParticles } from './HolidayParticles';
import { alreadyPlayed, markPlayed, useReducedMotion } from './useHolidays';
import './holidays.css';

/** Shows something for `durationMs`, at most once per visit for each `key`. */
function useOncePerVisit(key: string, enabled: boolean, durationMs: number) {
  const [shownKey, setShownKey] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled || alreadyPlayed(key)) return;
    // Wait a frame so React's development-mode effect replay doesn't use up the visit.
    const start = window.requestAnimationFrame(() => {
      markPlayed(key);
      setShownKey(key);
    });
    const stop = window.setTimeout(() => setShownKey(null), durationMs);
    return () => {
      window.cancelAnimationFrame(start);
      window.clearTimeout(stop);
    };
  }, [key, enabled, durationMs]);
  return enabled && shownKey === key;
}

export const INTRO_MS = 6000;

/** Screen-wide touches that play once per visit on the homepage. */
export function HolidayIntro({ decor }: { decor: HolidayDecor }) {
  const onHome = useLocation().pathname === '/';
  const reduced = useReducedMotion();
  const showIntro = useOncePerVisit(`${decor.key}:intro`, onHome && !reduced && Boolean(decor.intro), INTRO_MS);
  const showSleigh = useOncePerVisit(`${decor.key}:sleigh`, onHome && !reduced && decor.sleigh, 9000);
  return (
    <>
      {showIntro && decor.intro && <ScreenParticles particles={decor.intro} />}
      {showSleigh && <Sleigh />}
    </>
  );
}

function Sleigh() {
  return (
    <div className="holiday-sleigh" aria-hidden="true">
      <svg viewBox="0 0 132 44" width="140" height="47">
        <g fill="currentColor" stroke="currentColor" strokeLinecap="round">
          {/* Sleigh with Santa */}
          <circle cx="22" cy="10" r="3.2" stroke="none" />
          <path d="M17 11 l5 -7 l3 6z" stroke="none" />
          <ellipse cx="22" cy="17" rx="5" ry="4.5" stroke="none" />
          <circle cx="12" cy="14" r="5" stroke="none" />
          <path d="M6 18 h30 q5 0 7 -7 h3 q-1 14 -13 15 h-22 q-5 0 -5 -8z" stroke="none" />
          <path d="M4 32 h36 q6 0 8 -5" fill="none" strokeWidth="1.6" />
          <path d="M14 26 v6 M34 26 v6" fill="none" strokeWidth="1.4" />
          {/* Reins */}
          <path d="M44 14 Q66 22 86 15 Q100 20 114 11" fill="none" strokeWidth="0.8" />
          {/* Two reindeer */}
          {[0, 1].map(n => {
            const x = 70 + n * 30;
            return (
              <g key={n}>
                <ellipse cx={x} cy="20" rx="8.5" ry="4" stroke="none" />
                <path d={`M${x + 6} 18 l4 -6`} fill="none" strokeWidth="2.4" />
                <ellipse cx={x + 12} cy="11" rx="3.4" ry="2.4" stroke="none" />
                <path d={`M${x + 10} 9 l-2 -5 M${x + 9} 6 l-3 -1 M${x + 12} 9 l1 -5 M${x + 12.5} 6 l3 -1`} fill="none" strokeWidth="1" />
                <path d={`M${x - 6} 22 l-4 6 M${x - 3} 23 l0 7 M${x + 3} 23 l1 7 M${x + 6} 22 l4 6`} fill="none" strokeWidth="1.4" />
                <path d={`M${x - 8} 19 l-3 -2`} fill="none" strokeWidth="1.4" />
              </g>
            );
          })}
          <circle cx="115.5" cy="11.5" r="1.5" fill="#d63b3b" stroke="none" />
        </g>
      </svg>
    </div>
  );
}

const BULB_COLORS = ['#ff5a4f', '#4fd27a', '#ffc94a', '#5aa8ff', '#ff8fd0'];
const LIGHTS_HEIGHT = 220;

/** Points along a hanging strand from (x0, y0) to (x1, y1) that sags by `sag`. */
function swag(x0: number, y0: number, x1: number, y1: number, sag: number) {
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2 + sag * 2;
  const at = (t: number) => ({
    x: (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t ** 2 * x1,
    y: (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t ** 2 * y1,
  });
  return { path: `M${x0} ${y0} Q${cx} ${cy} ${x1} ${y1}`, at };
}

function strandsFor(width: number) {
  const strands: { path: string; bulbs: { x: number; y: number; angle: number }[] }[] = [];
  // A long front strand in deep swoops, and a fainter one behind it, offset by half a swoop.
  // Phones have less room above the hero's text, so the swoops are shallower there.
  const narrow = width < 768;
  const rows = [
    { top: narrow ? 6 : 26, sag: narrow ? 30 : 46, span: Math.max(260, width / Math.max(2, Math.round(width / 460))), offset: 0 },
    { top: narrow ? 0 : 8, sag: narrow ? 18 : 30, span: Math.max(200, width / Math.max(2, Math.round(width / 340))), offset: 0.5 },
  ];
  rows.forEach(({ top, sag, span, offset }, row) => {
    for (let x0 = -span * offset; x0 < width; x0 += span) {
      const { path, at } = swag(x0, top, x0 + span, top, sag);
      const count = Math.round(span / 34);
      const bulbs = Array.from({ length: count - 1 }, (_, i) => {
        const t = (i + 1) / count;
        const p = at(t);
        const next = at(t + 0.01);
        return { ...p, angle: (Math.atan2(next.y - p.y, next.x - p.x) * 180) / Math.PI };
      });
      strands.push({ path, bulbs: row === 0 ? bulbs : bulbs.filter((_, i) => i % 2 === 0) });
    }
  });
  return strands;
}

/** Glowing strands of lights draped across the top of the homepage, behind the hero's content. */
export function HolidayStringLights({ decor }: { decor: HolidayDecor }) {
  const onHome = useLocation().pathname === '/';
  const [box, setBox] = useState<{ top: number; width: number } | null>(null);

  useEffect(() => {
    if (!decor.stringLights || !onHome) return;
    const measure = () => {
      const main = document.querySelector('main');
      if (!main) return;
      const rect = main.getBoundingClientRect();
      setBox({ top: Math.round(rect.top + window.scrollY), width: document.documentElement.clientWidth });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    return () => observer.disconnect();
  }, [decor.stringLights, onHome]);

  const strands = useMemo(() => (box ? strandsFor(box.width) : []), [box]);
  if (!decor.stringLights || !onHome || !box) return null;

  let n = 0;
  return (
    <svg
      className="holiday-string-lights"
      style={{ top: box.top }}
      width={box.width}
      height={LIGHTS_HEIGHT}
      viewBox={`0 0 ${box.width} ${LIGHTS_HEIGHT}`}
      aria-hidden="true"
    >
      <defs>
        <filter id="holiday-bulb-glow" x="-200%" y="-200%" width="500%" height="500%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
      </defs>
      {strands.map((strand, s) => (
        <g key={s} className={s % 2 ? 'holiday-strand-back' : undefined}>
          <path d={strand.path} className="holiday-wire" />
          {strand.bulbs.map(bulb => {
            const i = n++;
            const color = BULB_COLORS[i % BULB_COLORS.length];
            const delay = `${(i * 677) % 4000}ms`;
            return (
              <g key={i} transform={`translate(${bulb.x} ${bulb.y}) rotate(${bulb.angle})`}>
                <circle cy="7" r="9" fill={color} filter="url(#holiday-bulb-glow)" className="holiday-glow" style={{ animationDelay: delay }} />
                <rect x="-2" y="-1" width="4" height="3.5" rx="0.8" fill="#4a5560" />
                <ellipse cy="7" rx="3.6" ry="5" fill={color} className="holiday-bulb" style={{ animationDelay: delay }} />
                <ellipse cx="-1.2" cy="5.2" rx="1" ry="1.8" fill="white" opacity="0.55" />
              </g>
            );
          })}
        </g>
      ))}
    </svg>
  );
}

interface Burst { id: number; x: number; y: number; particles: Particles }

/** The header crest, with a holiday surprise when it's tapped. */
export function HolidayCrest({ decor }: { decor: HolidayDecor }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const onHome = useLocation().pathname === '/';
  const [bursts, setBursts] = useState<Burst[]>([]);
  const ghostFirstVisit = useOncePerVisit(`${decor.key}:ghost`, onHome && !reduced && decor.ghostPeek, 3200);
  const [ghostReplay, setGhostReplay] = useState(0);
  const ghostTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(ghostTimer.current), []);

  const onTap = () => {
    if (reduced) return;
    if (decor.ghostPeek) {
      setGhostReplay(n => n + 1);
      window.clearTimeout(ghostTimer.current);
      ghostTimer.current = window.setTimeout(() => setGhostReplay(0), 3200);
    }
    const box = ref.current?.getBoundingClientRect();
    if (!decor.logoTap || !box) return;
    const burst = { id: Date.now(), x: box.left + box.width / 2, y: box.top + box.height / 2, particles: decor.logoTap };
    setBursts(current => [...current.slice(-2), burst]);
    window.setTimeout(() => setBursts(current => current.filter(b => b.id !== burst.id)), 1800);
  };

  const ghost = ghostFirstVisit || ghostReplay > 0;
  return (
    <div className="holiday-crest" onClick={onTap}>
      {ghost && <Ghost key={ghostReplay} />}
      <div ref={ref} className="china-crest" />
      {bursts.map(b => <BurstParticles key={b.id} particles={b.particles} x={b.x} y={b.y} />)}
    </div>
  );
}

function Ghost() {
  return (
    <svg className="holiday-ghost" viewBox="0 0 24 28" width="24" height="28" aria-hidden="true">
      <path d="M12 2C6.5 2 3 6 3 11.5V26l3-2.5 3 2.5 3-2.5 3 2.5 3-2.5 3 2.5V11.5C21 6 17.5 2 12 2z" fill="#fff" stroke="rgb(31 75 122 / 35%)" strokeWidth="1" />
      <circle cx="9" cy="11" r="1.4" fill="#1e2a35" />
      <circle cx="15" cy="11" r="1.4" fill="#1e2a35" />
      <ellipse cx="12" cy="15.5" rx="1.6" ry="1.2" fill="#1e2a35" opacity="0.7" />
      <circle cx="6.8" cy="14" r="1.3" fill="#f4a6b4" opacity="0.6" />
      <circle cx="17.2" cy="14" r="1.3" fill="#f4a6b4" opacity="0.6" />
    </svg>
  );
}

const EGG_PAGES = ['/', '/about', '/schedule', '/contact'];

/** A tiny egg tucked into the footer of one page each day, for kids to find. */
export function HiddenEgg({ decor }: { decor: HolidayDecor }) {
  const { pathname } = useLocation();
  const reduced = useReducedMotion();
  const key = `${decor.key}:egg`;
  const [foundKey, setFoundKey] = useState<string | null>(null);
  const found = foundKey === key || alreadyPlayed(key);
  const [pop, setPop] = useState<{ x: number; y: number } | null>(null);
  useEffect(() => {
    if (!pop) return;
    const timer = window.setTimeout(() => setPop(null), 2600);
    return () => window.clearTimeout(timer);
  }, [pop]);

  const now = new Date();
  const dayOfYear = Math.floor((now.getTime() - new Date(now.getFullYear(), 0, 0).getTime()) / 86_400_000);
  const page = EGG_PAGES[dayOfYear % EGG_PAGES.length];
  const left = 12 + (dayOfYear * 37) % 72;

  if (!decor.hiddenEgg) return null;
  return (
    <>
      {!found && pathname === page && (
        <button
          type="button"
          className="holiday-egg"
          style={{ left: `${left}%` }}
          aria-label="You found a hidden Easter egg! Tap it"
          onClick={event => {
            const box = event.currentTarget.getBoundingClientRect();
            markPlayed(key);
            setFoundKey(key);
            setPop({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
          }}
        >
          <svg viewBox="0 0 20 26" width="18" height="23" aria-hidden="true">
            <path d="M10 1C5 1 1 9 1 15.5 1 21 5 25 10 25s9-4 9-9.5C19 9 15 1 10 1z" fill="#f7c8d8" />
            <path d="M1.6 12.5l3-2 3 2 2.4-2 2.4 2 3-2 3 2" fill="none" stroke="#9fc7ef" strokeWidth="1.8" />
            <path d="M1.2 17l3-2 3 2 2.8-2 2.8 2 3-2 3 2" fill="none" stroke="#f2d16b" strokeWidth="1.8" />
          </svg>
        </button>
      )}
      {pop && (
        <>
          {!reduced && <BurstParticles particles={{ shape: 'confetti', motion: 'fall' }} x={pop.x} y={pop.y} />}
          <div className="holiday-egg-found" role="status" style={{ left: pop.x, top: pop.y }}>You found the egg!</div>
        </>
      )}
    </>
  );
}
