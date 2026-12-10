import maplibregl from 'maplibre-gl';
import {$,esc} from './util.js';
import {S} from './state.js';
import {map} from './map.js';
import {closeCard,closeFilters} from './mobile.js';
import {hhmm,romeDate,romeNow,sunPos,sunTimes} from './sun.js';
import {t} from './i18n.js';
import {ask,workers} from './terrainpool.js';

/* ---------- Sonne & Schatten ----------
   Eigene Kartenebene: für eine Uhrzeit wird aus dem Geländemodell gerechnet, wo Sonne ist und wo Schatten
   (auch Schlagschatten der Berge gegenüber). Die Rechnung läuft in Web Workern (terrainworker.js).
   Zwei Ebenen im Wechsel: die neue Zeit wird unsichtbar geladen und erst eingeblendet, wenn sie fertig ist. */
const STEP=5,PLAY_STEP=10,ZMIN=8;
const SH={on:false,iso:'',min:0,front:0,pend:null,req:0,playing:false,timer:0,deb:0,pt:null,mark:null,q:0};

let emptyP=null;
const empty=()=>emptyP??=new OffscreenCanvas(1,1).convertToBlob({type:'image/png'}).then(b=>b.arrayBuffer());
maplibregl.addProtocol('sonne',async(params,ac)=>{
  const[path,q]=params.url.replace('sonne://','').split('?'),[z,x,y]=path.split('/').map(Number),tm=+new URLSearchParams(q).get('t');
  const ws=workers(),w=ws[(x+2*y)%ws.length];                    // Nachbarkacheln auf alle Worker verteilt
  started.add(tm);inflight.set(tm,(inflight.get(tm)||0)+1);
  try{const r=await ask(w,{type:'tile',z,x,y,t:tm},ac.signal);return{data:r.buf||(await empty()).slice(0)}}
  finally{inflight.set(tm,inflight.get(tm)-1);if(tm===SH.req)setTimeout(swapIfReady,0)}
});
/* je Zeitpunkt: wurden schon Kacheln angefragt, wie viele laufen noch */
const started=new Set(),inflight=new Map();

/* ---------- Kartenebenen ---------- */
const when=()=>romeDate(SH.iso,SH.min).getTime();
const tiles=tm=>[`sonne://{z}/{x}/{y}?t=${tm}`];
function layers(){
  if(map.getSource('sun0'))return;
  const firstSym=(map.getStyle().layers.find(l=>l.type==='symbol')||{}).id;
  for(const i of[0,1]){
    map.addSource('sun'+i,{type:'raster',tiles:tiles(when()),tileSize:512,minzoom:ZMIN-1,maxzoom:11});   // große Kacheln, ab Zoom 12 vergrößert: Gelände ist ohnehin nur so fein
    map.addLayer({id:'sun'+i,type:'raster',source:'sun'+i,layout:{visibility:i===SH.front&&SH.on?'visible':'none'},
      paint:{'raster-opacity':1,'raster-opacity-transition':{duration:250},'raster-fade-duration':0}},firstSym);
  }
  SH.pend=null;
}
const vis=(i,on)=>map.getLayer('sun'+i)&&map.setLayoutProperty('sun'+i,'visibility',on?'visible':'none');
/* neue Zeit: in die verdeckte Ebene laden, erst wenn sie fertig ist umschalten */
function load(){
  if(!SH.on||!map.getSource('sun0'))return;
  const tm=when();if(tm===SH.req)return;SH.req=tm;
  const b=SH.pend??1-SH.front;
  map.getSource('sun'+b).setTiles(tiles(tm));
  map.setPaintProperty('sun'+b,'raster-opacity',0);vis(b,true);
  SH.pend=b;$('#sun').setAttribute('aria-busy','true');
}
/* fertig, wenn alle Kacheln der neuen Zeit gerechnet sind (idle: alles geladen, auch wenn nichts angefragt wurde) */
function swapIfReady(idle){
  const b=SH.pend;if(b==null||!map.getSource('sun'+b))return;
  if(!idle&&(!started.has(SH.req)||inflight.get(SH.req)>0||!map.isSourceLoaded('sun'+b)))return;
  const old=SH.front;SH.front=b;SH.pend=null;
  map.setPaintProperty('sun'+b,'raster-opacity',1);map.setPaintProperty('sun'+old,'raster-opacity',0);
  setTimeout(()=>{if(SH.front!==old&&SH.pend!==old)vis(old,false)},300);
  $('#sun').setAttribute('aria-busy','false');
  if(SH.playing)SH.timer=setTimeout(step,350);
}

/* ---------- Abspielen: Sonnenaufgang bis -untergang in der Kartenmitte ---------- */
function dayRange(){
  const c=map.getCenter(),st=sunTimes(romeDate(SH.iso,12*60),c.lat,c.lng,0);
  if(!st.rise||!st.set)return[0,1440-STEP];
  const m=d=>romeNow(d).min;
  return[Math.max(0,Math.floor((m(st.rise)-20)/STEP)*STEP),Math.min(1440-STEP,Math.ceil((m(st.set)+20)/STEP)*STEP)];
}
function step(){
  if(!SH.playing)return;
  const[a,b]=dayRange();let m=SH.min+PLAY_STEP;if(m>b||m<a)m=a;
  setMin(m);
}
function play(on){
  SH.playing=on;clearTimeout(SH.timer);
  $('#sunPlay').setAttribute('aria-pressed',on);$('#sunPlay').textContent=on?t('Pause'):t('Abspielen');
  if(on)step();
}

/* ---------- Bedienung ---------- */
function setMin(m){SH.min=m;$('#sunT').value=m;render();load()}
const dirs=()=>t('N,NO,O,SO,S,SW,W,NW').split(',');
const hm=min=>`${String(Math.floor(min/60)%24).padStart(2,'0')}:${String(min%60).padStart(2,'0')}`;
function render(){
  $('#sunTime').textContent=hm(SH.min);
  const c=map.getCenter(),d=romeDate(SH.iso,SH.min),p=sunPos(d,c.lat,c.lng),st=sunTimes(d,c.lat,c.lng,0);
  $('#sunInfo').textContent=p.alt>0
    ?t('Sonne {h}° hoch aus {d}',{h:Math.round(p.alt),d:dirs()[Math.round(p.az/45)%8]})+(st.rise?` · ${t('Aufgang {a}, Untergang {b}',{a:hhmm(st.rise),b:hhmm(st.set)})}`:'')
    :t('Sonne unter dem Horizont')+(st.rise?` · ${t('Aufgang {a}, Untergang {b}',{a:hhmm(st.rise),b:hhmm(st.set)})}`:'');
  $('#sunZoom').hidden=map.getZoom()>=ZMIN;
}
/* Sonnenzeiten am angetippten Punkt */
async function pointQuery(){
  const pt=SH.pt;if(!pt)return;
  const q=++SH.q,iso=SH.iso;
  $('#sunPt').innerHTML=`<span class="mut">${esc(t('Rechne Sonnenzeiten …'))}</span>`;
  const r=await ask(workers()[0],{type:'day',lon:pt[0],lat:pt[1],iso});
  if(q!==SH.q||!SH.on)return;
  if(r.error){$('#sunPt').textContent=t('Gelände konnte nicht geladen werden.');return}
  const tot=r.spans.reduce((a,[x,y])=>a+y-x,0);
  $('#sunPt').innerHTML=r.spans.length
    ?`<b>${esc(t('Sonne hier'))}</b> ${r.spans.map(([a,b])=>`${hm(a)}–${hm(b)}`).join(', ')} <span class="mut">· ${esc(t('{h} h {m} min',{h:Math.floor(tot/60),m:tot%60}))}</span>`
    :`<b>${esc(t('Hier heute keine direkte Sonne.'))}</b>`;
}
function setPoint(ll){
  SH.pt=ll;
  if(!SH.mark){const el=document.createElement('div');el.className='sunmark';SH.mark=new maplibregl.Marker({element:el})}
  SH.mark.setLngLat(ll).addTo(map);
  pointQuery();
}

export function toggleSun(on=!SH.on){
  if(on===SH.on)return;
  SH.on=on;S.sun=on;document.body.classList.toggle('sunmode',on);
  for(const b of document.querySelectorAll('#tSun,#fSun'))b.setAttribute('aria-pressed',on);
  if(on){
    const n=romeNow();SH.iso=n.iso;SH.min=Math.round(n.min/STEP)*STEP%1440;
    dispatchEvent(new CustomEvent('gk:tool',{detail:'sun'}));
    closeFilters();closeCard();
    $('#sunD').value=SH.iso;$('#sunT').value=SH.min;$('#sunPt').innerHTML=`<span class="mut">${esc(t('Tippe auf die Karte: Sonnenzeiten an diesem Punkt.'))}</span>`;
    layers();
    for(const i of[0,1]){map.setPaintProperty('sun'+i,'raster-opacity',i===SH.front?1:0);vis(i,i===SH.front)}
    SH.req=when();map.getSource('sun'+SH.front).setTiles(tiles(SH.req));
    render();
    if(map.getZoom()<ZMIN+1)map.easeTo({zoom:ZMIN+2.5,duration:900});
  }else{
    play(false);SH.pend=null;SH.pt=null;SH.q++;SH.mark?.remove();
    vis(0,false);vis(1,false);
  }
}

export function init(){
  map.on('style.load',()=>{layers();if(SH.on){vis(SH.front,true);SH.req=when();map.getSource('sun'+SH.front).setTiles(tiles(SH.req))}});
  map.on('sourcedata',e=>{if(SH.pend!=null&&e.sourceId==='sun'+SH.pend)swapIfReady(false)});
  map.on('idle',()=>swapIfReady(true));
  map.on('moveend',()=>{if(SH.on)render()});
  map.on('click',e=>{
    if(!SH.on||S.drawing)return;
    const f=map.getLayer('peak-dot')&&map.queryRenderedFeatures([[e.point.x-12,e.point.y-12],[e.point.x+12,e.point.y+12]],{layers:['peak-dot']})[0];
    setPoint(f?f.geometry.coordinates.slice(0,2):[e.lngLat.lng,e.lngLat.lat]);
  });
  for(const id of['#tSun','#fSun'])$(id).onclick=()=>toggleSun();
  $('#sunX').onclick=()=>toggleSun(false);
  /* beim Ziehen: Uhrzeit sofort, Schatten kurz danach */
  $('#sunT').oninput=e=>{play(false);SH.min=+e.target.value;render();clearTimeout(SH.deb);SH.deb=setTimeout(load,200)};
  $('#sunT').onchange=e=>{clearTimeout(SH.deb);setMin(+e.target.value)};
  $('#sunD').onchange=e=>{if(!e.target.value)return;SH.iso=e.target.value;render();load();if(SH.pt)pointQuery()};
  $('#sunPlay').onclick=()=>play(!SH.playing);
  addEventListener('keydown',e=>{if(e.key==='Escape'&&SH.on&&!e.target.closest('input,textarea,select'))toggleSun(false)});
  addEventListener('gk:view',e=>{if(e.detail!=='map'&&SH.on)toggleSun(false)});
  addEventListener('gk:tool',e=>{if(e.detail!=='sun'&&SH.on)toggleSun(false)});
}
