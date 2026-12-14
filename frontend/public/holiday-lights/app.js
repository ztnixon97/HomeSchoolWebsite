'use strict';
export function mountHolidayDrive(root) {
const $=id=>root.querySelector('#'+id);
const abort = new AbortController();
const { signal } = abort;
const on=(element,event,handler)=>element?.addEventListener(event,handler,{signal});
const routeColor='#a12a39';
const deadline=Date.parse('2027-01-01T05:00:00Z');
function isExpired(){
  if(Date.now()<deadline)return false;
  $('tour').hidden=true;$('expired').hidden=false;if($('install'))$('install').hidden=true;return true;
}
let promptForInstall;
on(window,'beforeinstallprompt',e=>{
  if(!$('install')||isExpired())return;e.preventDefault();
  promptForInstall=e;$('install').hidden=false;
});
on($('install'),'click',async ()=>{
  if(promptForInstall)await promptForInstall.prompt();
  promptForInstall=null;$('install').hidden=true;
});
on(window,'appinstalled',()=>{if($('install'))$('install').hidden=true;});
on(document,'visibilitychange',isExpired);
const interval=setInterval(isExpired,30000);
if('serviceWorker' in navigator&&!isExpired()){
  navigator.serviceWorker.register('/holiday-lights/sw.js',{scope:'/holiday-lights/'}).catch(()=>{});
}
let rows=[], selected=new Set(), result=null, map, pinGroup, lineGroup, currentBounds, resolved=null, provider="apple";
function make(tag,text,cls){const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;}
function status(message,isError=false){$('status').textContent=message;$('status').classList.toggle('error',isError);}
function updateSelection(){const c=selected.size;
  $('selection-count').textContent=c+' of '+rows.length+' selected';
  $('submit').disabled=!c||$('form').getAttribute('aria-busy')==='true';
}
function resetRoute(){
  result=null;$('results').hidden=true;lineGroup?.clearLayers();
  $('map-caption').textContent=rows.length+' displays';
  if(map&&rows.length)currentBounds=L.latLngBounds(rows.map(s=>[s.lat,s.lon]));
}
function addPin(stop,number,opts={}){
  if(!map)return;
  const size=opts.home?26:23;
  const icon=L.divIcon({className:'map-pin'+(opts.home?' home':opts.inactive?' inactive':''),
    html:String(number),iconSize:[size,size],iconAnchor:[size/2,size/2],popupAnchor:[0,-size/2]});
  const marker=L.marker([stop.lat,stop.lon],{icon,title:stop.address||'Start and finish',alt:stop.address||'Start and finish'}).addTo(pinGroup);
  marker.bindPopup(make('div',opts.home?'Start and finish'+(stop.address?' · '+stop.address:''):
    (opts.visit?'Visit '+number+'. ':'Town stop '+number+'. ')+stop.address));return marker;
}
function showPins(){
  if(!map)return;
  pinGroup.clearLayers();
  const visits=new Map(result?result.visits.map((s,i)=>[s.id,i+1]):[]);
  rows.forEach(s=>{
    if(result&&!visits.has(s.id))return;
    addPin(s,visits.get(s.id)||s.id,{visit:!!result,inactive:!selected.has(s.id)});
  });
  if(result)addPin(result.start,'S',{home:true});
}
function fit(){
  if(map&&currentBounds?.isValid())map.fitBounds(currentBounds,{padding:[33,33],maxZoom:16});
}
async function api(path,payload){
  const r=await fetch(path,payload?{signal,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}:{signal});
  if(!(r.headers.get('Content-Type')||'').includes('application/json'))throw Error('The service didn’t return a route. Try again.');
  const data=await r.json();
  if(!r.ok){const e=Error(data.error||'Can’t plan the drive.');e.matches=data.matches;throw e;}
  return data;
}
function render(data){
  result=data;showPins();
  if(map){
    lineGroup.clearLayers();
    const outline=L.geoJSON(data.geometry,{style:{color:'white',weight:8,opacity:.93,interactive:false}}).addTo(lineGroup);
    L.geoJSON(data.geometry,{style:{color:routeColor,weight:4.5,opacity:.94,interactive:false}}).addTo(lineGroup);
    currentBounds=outline.getBounds(); currentBounds.extend(pinGroup.getLayers().map(p=>p.getLatLng()));fit();
  }
  $('stats').textContent=data.visits.length+' displays · ~'+Math.round(data.seconds/60)+' min · '+(data.meters/1609.344).toFixed(1)+' mi';
  $('map-caption').textContent=data.visits.length+' displays';
  $('order').replaceChildren();
  drawLinks();
  data.visits.forEach(s=>$('order').append(make('li',s.address)));
  $('results').hidden=false;
}
function drawLinks(){
  if(!result)return;
  const google=provider==='google', name=google?'Google Maps':'Apple Maps';
  const hrefs=(google?result.google_links:result.links)||[];
  $('links').replaceChildren();
  for(const b of $('providers').querySelectorAll('button')){
    b.setAttribute('aria-pressed',String(b.dataset.provider===provider));
  }
  for(const [i,url] of hrefs.entries()){
    const u=new URL(url), expected=google?'https://www.google.com':'https://maps.apple.com';
    if(u.origin!==expected)continue;
    const label=hrefs.length===1?'Open '+name:'Leg '+(i+1)+' ↗';
    const a=make('a',label,'map-link');
    a.href=u.href;a.setAttribute('aria-label',name+' leg '+(i+1));
    $('links').append(a);
  }
}
on($('providers'),'click',e=>{
  const b=e.target.closest('button[data-provider]');
  if(b){provider=b.dataset.provider;drawLinks();}
});
function addressMatches(matches){
  $('matches').replaceChildren();
  $('matches').hidden=!matches.length;
  for(const address of matches){
    const b=make('button',address.address,'address-match');
    b.type='button';
    on(b,'click',()=>{
      resolved=address;$('start').value=address.address;addressMatches([]);
      $('form').requestSubmit();
    });
    $('matches').append(b);
  }
}
on($('start'),'input',()=>{
  resolved=null;addressMatches([]);resetRoute();showPins();status('');
});
function choose(){
  $('choices').replaceChildren();
  rows.forEach(s=>{
    const row=make('label',null,'choice'), cb=make('input');cb.type='checkbox';cb.checked=selected.has(s.id);
    on(cb,'change',()=>{if(cb.checked)selected.add(s.id);else selected.delete(s.id);
      resetRoute();updateSelection();showPins();status('');});
    row.append(cb,make('span',String(s.id),'display-id'),make('span',s.address));$('choices').append(row);
  });
  updateSelection();showPins();
}
on($('all'),'click',()=>{selected=new Set(rows.map(s=>s.id));resetRoute();choose();status('');});
on($('none'),'click',()=>{selected.clear();resetRoute();choose();status('');});
on($('fit'),'click',fit);
on($('form'),'submit',async event=>{
  event.preventDefault();if(isExpired()||!selected.size)return;
  const start=$('start').value.trim();if(!start){status('Enter a starting address or coordinates.',true);return;}
  $('form').setAttribute('aria-busy','true');updateSelection();$('choose').inert=true;$('start').disabled=true;
  status('Planning drive…');
  try{
    const request={start,displays:[...selected].sort((a,b)=>a-b)};
    if(resolved&&resolved.address===start)request.resolved=resolved;
    const data=await api('/api/holiday-lights/plan',request);if(signal.aborted)return;render(data);addressMatches([]);status('');
  }catch(e){
    if(signal.aborted)return;
    const candidates=Array.isArray(e.matches)?e.matches:[];
    addressMatches(candidates);status(e.message,!candidates.length);
  }
  finally{if(!signal.aborted){$('form').removeAttribute('aria-busy');$('choose').inert=false;$('start').disabled=false;updateSelection();}}
});
(async()=>{
  if(isExpired())return;
  try{
    const data=await api('/api/holiday-lights/displays');if(signal.aborted)return;rows=data.displays;selected=new Set(rows.map(s=>s.id));
    if(window.L){
      map=L.map('map',{scrollWheelZoom:false}).setView([39.137,-77.713],14);
      L.tileLayer(data.tiles,{maxZoom:19,attribution:data.attribution}).addTo(map);
      lineGroup=L.layerGroup().addTo(map);pinGroup=L.layerGroup().addTo(map);
      L.control.scale({imperial:true,metric:false}).addTo(map);
      currentBounds=L.latLngBounds(rows.map(s=>[s.lat,s.lon]));fit();
    }else{$('map-caption').textContent='Map unavailable; driving links still work.';}
    choose();status('');
  }catch(e){if(!signal.aborted)status(e.message,true);}
})();

return ()=>{abort.abort();clearInterval(interval);map?.remove();};
}
if(document.body.hasAttribute('data-lights-offline'))mountHolidayDrive(document);
