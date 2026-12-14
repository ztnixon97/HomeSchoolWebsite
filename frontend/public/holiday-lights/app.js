'use strict';
const $=id=>document.getElementById(id);
const routeColor='#a12a39';
const deadline=Date.parse('2027-01-01T05:00:00Z');
function isExpired(){
  if(Date.now()<deadline)return false;
  $('tour').hidden=true;$('expired').hidden=false;$('install').hidden=true;return true;
}
let promptForInstall;
window.addEventListener('beforeinstallprompt',e=>{
  e.preventDefault();if(isExpired())return;
  promptForInstall=e;$('install').hidden=false;
});
$('install').addEventListener('click',async ()=>{
  if(promptForInstall)await promptForInstall.prompt();
  promptForInstall=null;$('install').hidden=true;
});
window.addEventListener('appinstalled',()=>{$('install').hidden=true;});
document.addEventListener('visibilitychange',isExpired);
setInterval(isExpired,30000);
if('serviceWorker' in navigator&&!isExpired()){
  navigator.serviceWorker.register('/holiday-lights/sw.js',{scope:'/holiday-lights/'}).catch(()=>{});
}
let rows=[], selected=new Set(), result=null, map, pinGroup, lineGroup, currentBounds;
function make(tag,text,cls){const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;}
function status(message,isError=false){$('status').textContent=message;$('status').classList.toggle('error',isError);}
function updateSelection(){const c=selected.size;
  $('selection-count').textContent=c+' of '+rows.length+' selected';
  $('submit').disabled=!c||$('form').getAttribute('aria-busy')==='true';
}
function resetRoute(){result=null;$('results').hidden=true;lineGroup?.clearLayers();$('map-caption').textContent=rows.length+' locations on the town map';}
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
  const r=await fetch(path,payload?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}:{});
  if(!(r.headers.get('Content-Type')||'').includes('application/json'))throw Error('The service didn’t return a route. Try again.');
  const data=await r.json();if(!r.ok)throw Error(data.error||'The service didn’t finish.');return data;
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
  $('map-caption').textContent=data.visits.length+' displays on this drive';
  $('links').replaceChildren();$('order').replaceChildren();
  data.links.forEach((url,i)=>{
    const a=make('a','Apple Maps · Leg '+(i+1)+' ↗','map-link');const u=new URL(url);
    if(u.origin==='https://maps.apple.com'){a.href=u.href;$('links').append(a);}
  });
  data.visits.forEach(s=>$('order').append(make('li',s.address)));
  $('route-note').textContent=data.turnarounds+' modeled turnarounds · '+data.right_side+
    ' passenger-side arrivals. Apple Maps may use a different road between stops.';
  $('results').hidden=false;
}
function choose(){
  $('choices').replaceChildren();
  rows.forEach(s=>{
    const row=make('label',null,'choice'), cb=make('input');cb.type='checkbox';cb.checked=selected.has(s.id);
    cb.addEventListener('change',()=>{if(cb.checked)selected.add(s.id);else selected.delete(s.id);
      resetRoute();updateSelection();showPins();status('');});
    row.append(cb,make('span',String(s.id),'display-id'),make('span',s.address));$('choices').append(row);
  });
  updateSelection();showPins();
}
$('all').addEventListener('click',()=>{selected=new Set(rows.map(s=>s.id));resetRoute();choose();status('');});
$('none').addEventListener('click',()=>{selected.clear();resetRoute();choose();status('');});
$('fit').addEventListener('click',fit);
$('form').addEventListener('submit',async event=>{
  event.preventDefault();if(isExpired()||!selected.size)return;
  const start=$('start').value.trim();if(!start){status('Enter a starting address or coordinates.',true);return;}
  $('form').setAttribute('aria-busy','true');updateSelection();$('choose').inert=true;
  status('Finding a route. This can take up to a minute.');
  try{render(await api('/api/holiday-lights/plan',{start,displays:[...selected].sort((a,b)=>a-b)}));status('');}
  catch(e){status(e.message,true);}
  finally{$('form').removeAttribute('aria-busy');$('choose').inert=false;updateSelection();}
});
(async()=>{
  if(isExpired())return;
  try{
    const data=await api('/api/holiday-lights/displays');rows=data.displays;selected=new Set(rows.map(s=>s.id));
    if(window.L){
      map=L.map('map',{scrollWheelZoom:false}).setView([39.137,-77.713],14);
      L.tileLayer(data.tiles,{maxZoom:19,attribution:data.attribution}).addTo(map);
      lineGroup=L.layerGroup().addTo(map);pinGroup=L.layerGroup().addTo(map);
      L.control.scale({imperial:true,metric:false}).addTo(map);
      currentBounds=L.latLngBounds(rows.map(s=>[s.lat,s.lon]));fit();
    }else{$('map-caption').textContent='Map unavailable; driving links still work.';}
    choose();status('');
  }catch(e){status(e.message,true);}
})();
