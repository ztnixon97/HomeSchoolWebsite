'use strict';
const NAME='wlpc-purcellville-lights-2026-v3';
const DEADLINE=Date.parse('2027-01-01T05:00:00Z');
const ROOT='/holiday-lights/';
const ASSETS=[ROOT+'offline.html',ROOT+'style.css',ROOT+'app.js',ROOT+'leaflet.css',ROOT+'leaflet.js',
  ROOT+'manifest.webmanifest','/api/holiday-lights/displays','/chicken-logo.svg','/pwa-192.png','/pwa-512.png'];
const offlineHtml=()=>new Response('The 2026 Purcellville Holiday Lights tour planner has ended.',{
  status:410,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}});
self.addEventListener('install',e=>{
  if(Date.now()>=DEADLINE)return;
  e.waitUntil(caches.open(NAME).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith('wlpc-purcellville-lights-2026-')&&key!==NAME)await caches.delete(key);
  if(Date.now()>=DEADLINE)await caches.delete(NAME);
  await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const u=new URL(e.request.url);
  if(u.origin!==self.location.origin||!(ASSETS.includes(u.pathname)||u.pathname===ROOT))return;
  if(Date.now()>=DEADLINE){
    e.waitUntil(caches.delete(NAME));
    if(u.pathname.startsWith(ROOT)||u.pathname==='/api/holiday-lights/displays')e.respondWith(offlineHtml());
    return;
  }
  e.respondWith((async()=>{
    try{
      const response=await fetch(e.request);
      if(response.status===410){await caches.delete(NAME);return response;}
      if(response.ok&&u.pathname!==ROOT){try{await (await caches.open(NAME)).put(e.request,response.clone());}catch{/* quota must not break online use */}}
      return response;
    }catch{
      return await caches.match(u.pathname===ROOT?ROOT+'offline.html':e.request,{cacheName:NAME,ignoreSearch:true})||
        new Response('Not available offline.',{status:503});
    }
  })());
});
