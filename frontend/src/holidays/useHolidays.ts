import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { decorFor, HOLIDAYS, previewDate } from './calendar';

const PREVIEW_KEY = 'wlpc-holiday-preview';
const ONCE_PREFIX = 'wlpc-holiday-once:';
const playedThisLoad = new Set<string>();

/** Applies `?holiday=<id>` (or `?holiday=off`) and returns the preview kept for this visit. */
function applyPreviewParam(search: string) {
  const requested = new URLSearchParams(search).get('holiday');
  try {
    if (requested !== null) {
      // Let every effect play again for the preview.
      for (const key of Object.keys(sessionStorage)) {
        if (key.startsWith(ONCE_PREFIX)) sessionStorage.removeItem(key);
      }
      playedThisLoad.clear();
      if (HOLIDAYS.some(h => h.id === requested)) sessionStorage.setItem(PREVIEW_KEY, requested);
      else sessionStorage.removeItem(PREVIEW_KEY);
    }
    return sessionStorage.getItem(PREVIEW_KEY);
  } catch {
    return requested && HOLIDAYS.some(h => h.id === requested) ? requested : null;
  }
}

function usePreview() {
  const { search } = useLocation();
  const [state, setState] = useState(() => ({ search, preview: applyPreviewParam(search) }));
  if (state.search !== search) {
    setState({ search, preview: applyPreviewParam(search) });
  }
  return state.preview;
}

/** Today's date, refreshed when the tab comes back into view or the day rolls over. */
function useToday() {
  const [today, setToday] = useState(() => new Date());
  useEffect(() => {
    const refresh = () => setToday(new Date());
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime();
    const timer = window.setTimeout(refresh, midnight + 1000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [today]);
  return today;
}

export function useHolidayDecor() {
  const today = useToday();
  const preview = usePreview();
  const date = (preview && previewDate(preview, today)) || today;
  const dayKey = date.toDateString();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => decorFor(date), [dayKey]);
}

export function useReducedMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

/** True once the effect named `key` has already played during this visit. */
export function alreadyPlayed(key: string) {
  if (playedThisLoad.has(key)) return true;
  try { return sessionStorage.getItem(ONCE_PREFIX + key) !== null; } catch { return false; }
}

export function markPlayed(key: string) {
  playedThisLoad.add(key);
  try { sessionStorage.setItem(ONCE_PREFIX + key, '1'); } catch { /* storage is optional */ }
}
