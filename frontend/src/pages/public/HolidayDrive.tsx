import { useEffect, useRef } from 'react';
import './holiday-drive.css';

type DriveModule = { mountHolidayDrive: (root: HTMLElement) => () => void };
const assets = '/holiday-lights/';
let leaflet: Promise<void> | undefined;
function loadLeaflet() {
  return leaflet ??= new Promise<void>(resolve => {
    const script = document.createElement('script');
    script.src = assets + 'leaflet.js';
    script.onload = script.onerror = () => resolve();
    document.head.append(script);
  });
}

export default function HolidayDrive() {
  const root = useRef<HTMLElement>(null);
  const status = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    let active = true;
    let unmount: (() => void) | undefined;
    const oldTitle = document.title;
    document.title = 'Purcellville Holiday Lights | Western Loudoun Preschool Co-op';
    const style = document.createElement('link');
    style.rel = 'stylesheet';
    style.href = assets + 'leaflet.css';
    document.head.append(style);
    const script = assets + 'app.js';
    Promise.all([loadLeaflet(), import(/* @vite-ignore */ script) as Promise<DriveModule>])
      .then(([, drive]) => { if (active && root.current) unmount = drive.mountHolidayDrive(root.current); })
      .catch(() => { if (active && status.current) status.current.textContent = 'The planner didn’t load. Try refreshing the page.'; });
    return () => {
      active = false;
      unmount?.();
      style.remove();
      document.title = oldTitle;
    };
  }, []);

  return (
    <section ref={root} className="drive-planner">
      <div className="drive-heading">
        <div>
          <p className="text-xs uppercase tracking-[0.25em] text-ink/60 mb-2">Purcellville, Virginia · 2026</p>
          <h1 className="text-3xl sm:text-4xl font-semibold">Holiday Lights Tour</h1>
          <div className="accent-rule mt-3" />
        </div>
        <a className="text-sm font-semibold text-cobalt underline underline-offset-4" href="https://purcellvilleva.gov/DocumentCenter/View/14477/2026-Holiday-Lights-Tour-Scavenger-Hunt-and-Map" target="_blank" rel="noopener">Town map &amp; scavenger hunt</a>
      </div>
      <p id="expired" hidden>This season’s planner has ended.</p>
      <div id="tour" className="layout">
        <aside className="controls panel">
          <form id="form">
            <label htmlFor="start">Start &amp; finish</label>
            <div className="input-row"><input id="start" required maxLength="300" autoComplete="street-address"
              placeholder="Address or coordinates" /><button className="btn-primary" type="submit" id="submit" disabled>Plan drive</button></div>
            <p ref={status} id="status" role="status" aria-live="polite"></p>
            <div id="matches" className="matches" role="group" aria-label="Matching addresses" hidden></div>
            <details id="choose"><summary><span>Displays</span> <span id="selection-count"></span></summary>
              <div className="selection-tools"><button type="button" className="btn-ghost text-button" id="all">Select all</button><button type="button" className="btn-ghost text-button" id="none">Clear</button></div>
              <div id="choices" className="choices"></div>
            </details>
          </form>
          <section id="results" hidden aria-labelledby="results-title">
            <h2 id="results-title">Your drive</h2>
            <p id="stats" className="summary"></p>
            <div id="providers" className="providers" role="group" aria-label="Directions app">
              <button type="button" data-provider="apple" aria-pressed="true">Apple Maps</button>
              <button type="button" data-provider="google" aria-pressed="false">Google Maps</button>
            </div><div id="links"></div>
            <details><summary>Stop order</summary><ol id="order"></ol></details>
          </section>
        </aside>
        <section className="map-section panel" aria-label="Map of the holiday lights tour">
         <div className="map-head"><strong id="map-caption">28 displays</strong>
         <button type="button" id="fit" className="btn-ghost text-button">Fit map</button></div>
         <div id="map" aria-label="Interactive street map"></div>
         <p className="legend"><span className="dot" aria-hidden="true"></span> Display <span className="line" aria-hidden="true"></span> Planned drive <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener">Report a map issue</a></p>
        </section>
      </div>
    </section>
  );
}
