import GEO from './data/geo.json';
import {isWorld,showWorld} from './world.js';
import {$,esc,fmt,store} from './util.js';
import {AV,DIFF} from './config.js';
import {S,climbed,saveClimbed,saveTours,status,tourFor,tours} from './state.js';
import {pname} from './map.js';
import {refresh} from './list.js';
import {select,sunLine} from './card.js';
import {findRoutes,fmtT,profileSvg,routeGpx,routeMeta} from './routes.js';
import {gpxName} from './gpx.js';
import {updatePad} from './mobile.js';
import {compactRoute,makeTour,sections} from './tourdata.js';
import {FC_DAYS,climateDay,daysUntil,forecastDay,isoDay,mode,verdict,wmo} from './weather.js';
import {renderBook} from './book.js';
import {LOC,dec01,t as tx} from './i18n.js';

/* ---------- Ansichten: Karte · Touren · Gipfelbuch ---------- */
const PAGES={tours:'#pTours',book:'#pBook'};
export function setView(v){
  if(!['map','weather','tours','book','quiz'].includes(v))v='map';
  const was=S.view;S.view=v;document.body.dataset.view=v;
  for(const b of document.querySelectorAll('#appnav [role=tab]'))b.setAttribute('aria-selected',b.dataset.view===v);
  for(const[k,sel]of Object.entries(PAGES))$(sel).hidden=k!==v;
  if(PAGES[v]&&was!==v)$(PAGES[v]).scrollTop=0;
  renderViews();
  if(v==='map'||v==='weather')requestAnimationFrame(updatePad);
  if(was!==v)dispatchEvent(new CustomEvent('gk:view',{detail:v}));
}
/* Zähler an der Tab-Leiste und Inhalt der sichtbaren Seite */
export function renderViews(){
  $('#tabTn').textContent=tours.length||'';
  if(S.view==='tours'){if(editing())dirty=true;else renderTours();const s=sections(tours),n=s.up[0];
    $('#toursSub').textContent=n?tx('Nächste: {name} · {day}',{name:tourName(n),day:dayLabel(n.date)}):s.wish.length?tx('{n} Gipfel auf der Wunschliste',{n:s.wish.length}):tx('Noch nichts geplant')}
  if(S.view==='book')renderBook();
}

/* während jemand im Touren-Tab tippt, nicht neu zeichnen (sonst geht der Fokus verloren) */
let dirty=false;
const editing=()=>{const a=document.activeElement;return!!a&&$('#tours').contains(a)&&/^(INPUT|TEXTAREA)$/.test(a.tagName)};

/* ---------- Touren anlegen / ändern ---------- */
/* Anzeigename einer Tour: im Italienischen der italienische Gipfelname, falls bekannt */
const tourName=t=>{const p=S.peaks.find(x=>x.id===t.pid);return p?pname(p):t.name||tx('Gipfel ohne Namen')};
export const peakOf=t=>S.peaks.find(p=>p.id===t.pid)||{id:t.pid,name:t.name,ele:t.ele,lat:t.lat,lon:t.lon,it:''};
export function addTour(p){
  let t=tourFor(p.id);if(t)return t;
  t=makeTour(p);
  if(S.RT?.state==='ok'&&S.RT.pid===p.id)t.route=compactRoute(S.RT.list[S.RT.sel]);
  tours.push(t);saveTours();refresh();return t;
}
export function removeTour(id){const i=tours.findIndex(t=>t.id===id);if(i>=0){tours.splice(i,1);saveTours();open.delete(id);refresh();if(S.view==='tours')renderTours()}}
export function saveRoute(p){
  const t=tourFor(p.id);if(!t||S.RT?.state!=='ok'||S.RT.pid!==p.id)return;
  t.route=compactRoute(S.RT.list[S.RT.sel]);saveTours();refresh();
}
/* Tour in der Touren-Ansicht aufklappen und hinscrollen */
export function showTour(id){
  open.add(id);setView('tours');
  requestAnimationFrame(()=>document.querySelector(`.tour[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({block:'start'}));
}

/* ---------- Darstellung ---------- */
const open=new Set();
const dateOf=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const monShort=d=>d.toLocaleDateString(LOC,{month:'short'}).replace('.','');
export function dayLabel(s){
  const n=daysUntil(s),d=dateOf(s);
  const base=d.toLocaleDateString(LOC,{weekday:'short',day:'numeric',month:'short',...(d.getFullYear()!==new Date().getFullYear()?{year:'numeric'}:{})});
  return n===0?tx('heute, {d}',{d:base}):n===1?tx('morgen, {d}',{d:base}):base;
}
const relLabel=s=>{const n=daysUntil(s);return n===0?tx('heute'):n===1?tx('morgen'):n>1?tx('in {n} Tagen',{n}):n===-1?tx('gestern'):tx('vor {n} Tagen',{n:-n})};

function badge(t){
  if(!t.date)return`<span class="tdate wish" aria-hidden="true">♡</span>`;
  const d=dateOf(t.date);return`<span class="tdate${daysUntil(t.date)<0?' past':''}" aria-hidden="true"><b>${d.getDate()}</b>${esc(monShort(d))}</span>`;
}
function facts(p){
  const d=p.d!=null?DIFF[p.d]:null,a=p.a!=null?AV[p.a]:null;
  return`<dl class="facts">
    ${p.t!=null?`<dt>${tx('Tal')}</dt><dd>${esc(tx(GEO.tals[p.t]))}</dd>`:''}
    <dt>${tx('Schwierigkeit')}</dt><dd>${d?`<span class="chip" style="background:${d[2]};color:${[6,5].includes(p.d)?'#fff':'#111'}">${esc(tx(d[0]))}</span> ${esc(tx(d[1]))}`:tx('keine Angabe')}</dd>
    <dt>${tx('Lawinen heute')}</dt><dd>${a?`<span class="chip" style="background:${a[1]};color:${p.a===5?'#fff':'#111'}">${esc(tx(a[0]))}</span>`:tx('keine Angabe')}</dd>
    <dt>${tx('Schnee heute')}</dt><dd>${p.s==null?tx('keine Angabe'):p.s>=5?esc(tx('ca. {n} cm',{n:p.s})):tx('schneefrei')}</dd></dl>`;
}
function routeHtml(t){
  const r=t.route;
  if(!r)return`<div class="trt"><p class="tmut">${tx('Noch keine Route gemerkt. „Aufstiege berechnen“ zeigt die Wege; in der Gipfelkarte kannst du eine davon für diese Tour merken.')}</p></div>`;
  return`<div class="trt"><h4>${tx('Route')}</h4><div class="rsum"><i style="background:${r.col}">${esc(r.letter)}</i><span><b>${esc(r.from)}</b>
    <small>${esc(routeMeta(r))}</small></span></div>
    ${profileSvg(r)}</div>`;
}
function tourHtml(t){
  const p=peakOf(t),isOpen=open.has(t.id),sub=[`${fmt(t.ele)} m`,p.t!=null?tx(GEO.tals[p.t]):'',t.date?relLabel(t.date):tx('Wunschliste'),t.route?fmtT(t.route.t)+' h':''].filter(Boolean).join(' · ');
  return`<details class="tour" data-id="${esc(t.id)}"${isOpen?' open':''}>
    <summary>${badge(t)}<span class="tn2"><b>${esc(tourName(t))}</b><small>${esc(sub)}</small></span><span class="twx" data-wx="${esc(t.id)}"></span></summary>
    <div class="tbody">
      <div class="tf">
        <label>${tx('Datum')}<input type="date" data-k="date" value="${esc(t.date)}" min="${isoDay(new Date(Date.now()-365*864e5))}"></label>
        ${t.date?`<button class="tclr" data-a="nodate" type="button">${tx('auf Wunschliste')}</button>`:''}
      </div>
      <div class="twxbig" data-wxbig="${esc(t.id)}"><p class="tmut">${t.date?tx('Wetter wird geladen …'):tx('Datum wählen, dann erscheint hier das Wetter für den Tourentag.')}</p></div>
      ${facts(p)}
      ${routeHtml(t)}
      <label class="tnote">${tx('Notiz')}<textarea data-k="note" placeholder="${esc(tx('Mit wem, Ausrüstung, Treffpunkt …'))}">${esc(t.note)}</textarea></label>
      <div class="tact">
        <button data-a="map" type="button">${tx('Auf Karte zeigen')}</button>
        <button data-a="routes" type="button">${tx('Aufstiege berechnen')}</button>
        ${t.route?`<button data-a="gpx" type="button">GPX</button>`:''}
        ${t.date&&daysUntil(t.date)<=0&&!climbed[t.pid]?`<button data-a="done" class="pri" type="button">${tx('Als bestiegen eintragen')}</button>`:''}
        <button data-a="del" class="del" type="button">${tx('Entfernen')}</button>
      </div>
    </div></details>`;
}
export function renderTours(){
  const el=$('#tours');if(!el)return;dirty=false;
  if(!tours.length){el.innerHTML=`<div class="tempty"><b>${tx('Noch keine Touren')}</b><p>${tx('Wähle auf der Karte einen Gipfel und tippe auf <b>„Tour planen“</b>. Ohne Datum landet er auf deiner Wunschliste, mit Datum siehst du hier das Wetter für den Tag.')}</p><button class="tomap" data-go="map" type="button">${tx('Zur Karte')}</button></div>`;return}
  const s=sections(tours),sec=(h,l)=>l.length?`<h3 class="th">${h}</h3>`+l.map(tourHtml).join(''):'';
  const pg=$('#pTours'),y=pg.scrollTop;
  el.innerHTML=sec(tx('Demnächst'),s.up)+sec(tx('Wunschliste'),s.wish)+sec(tx('Vergangen'),s.past);
  pg.scrollTop=y;
  for(const t of s.up)if(mode(t.date)==='forecast')loadMini(t);
  for(const id of open){const t=tours.find(x=>x.id===id);if(t)loadBig(t)}
}

/* ---------- Wetter ---------- */
const num=v=>v==null?'–':Math.round(v);
async function loadMini(t){
  try{const d=await forecastDay(peakOf(t),t.date),el=document.querySelector(`[data-wx="${CSS.escape(t.id)}"]`);if(!el||!d)return;
    const v=verdict(d);el.innerHTML=`<span class="v ${v.k}" title="${esc(tx('Tourenwetter {v}',{v:tx(v.t)}))}"></span>${num(d.tmax)}°`}catch{}
}
async function loadBig(t){
  const el=()=>document.querySelector(`[data-wxbig="${CSS.escape(t.id)}"]`),date=t.date,m=mode(date),p=peakOf(t);
  if(!date||!el())return;
  if(m==='past'){el().innerHTML=`<p class="tmut">${esc(tx('Tourentag war {d}',{d:dayLabel(date)}))}${climbed[t.pid]?' · '+tx('im Gipfelbuch eingetragen ✓'):''}</p>`;return}
  try{
    if(m==='forecast'){
      const d=await forecastDay(p,date);if(t.date!==date||!el())return;
      if(!d){el().innerHTML=`<p class="tmut">${tx('Für diesen Tag gibt es noch keine Vorhersage.')}</p>`;return}
      const v=verdict(d),far=daysUntil(date)>=7;
      el().innerHTML=`<div class="wx"><div class="now"><span class="num">${num(d.tmax)}° <small>/ ${num(d.tmin)}°</small></span><span>${esc(tx(wmo(d.code)))}</span><span class="vchip ${v.k}">${esc(tx('Tourenwetter {v}',{v:tx(v.t)}))}</span></div>
        <div>${tx('Niederschlag')} ${d.pop??0} %${d.prec?` (${dec01(d.prec)} mm)`:''}${d.snow?` · ${tx('Neuschnee')} ${dec01(d.snow)} cm`:''}</div>
        <div>${esc(tx('Wind bis {w} km/h, Böen {g} km/h',{w:num(d.wind),g:num(d.gust)}))}${d.fz!=null?` · ${tx('Nullgradgrenze')} ${fmt(d.fz)} m`:''}</div>
        <div>${tx('Sonne am Gipfel')} ${sunLine(p,dateOf(date))}${d.sun!=null?` · ${esc(tx('{h} h Sonnenschein',{h:dec01(d.sun/3600)}))}`:''}</div>
        <p class="note">${esc(tx('Vorhersage für {m} m am Gipfel (Open-Meteo).',{m:fmt(p.ele)}))}${far?' '+tx('Mehr als eine Woche voraus – nur eine Tendenz.'):''}</p></div>`;
    }else{
      el().innerHTML=`<p class="tmut">${tx('Lade Klimawerte der letzten 10 Jahre …')}</p>`;
      const c=await climateDay(p,date,store);if(t.date!==date||!el())return;
      const fc=new Date(dateOf(date).getTime()-(FC_DAYS-1)*864e5);
      if(!c){el().innerHTML=`<p class="tmut">${tx('Keine Klimawerte verfügbar.')}</p>`;return}
      el().innerHTML=`<div class="wx clim"><div class="now"><span class="num">${num(c.tmax)}° <small>/ ${num(c.tmin)}°</small></span><span>${tx('so ist es dort typischerweise')}</span></div>
        <div>${esc(tx('Niederschlag an {a} % der Tage · Schneefall an {b} %',{a:c.wet,b:c.snowy}))}</div>
        <div>${esc(tx('Sturm (Wind ab 40 km/h) an {a} % der Tage',{a:c.windy}))}</div>
        <div>${tx('Sonne am Gipfel')} ${sunLine(p,dateOf(date))}</div>
        <p class="note">${esc(tx('Mittel um den {d} aus {a}–{b} (Open-Meteo-Archiv, ±3 Tage). Die echte Vorhersage gibt es ab {f}.',{d:dateOf(date).toLocaleDateString(LOC,{day:'numeric',month:'long'}),a:c.first,b:c.last,f:dayLabel(isoDay(fc))}))}</p></div>`;
    }
  }catch{if(el())el().innerHTML=`<p class="tmut">${tx('Wetter gerade nicht erreichbar.')}</p>`}
}

/* ---------- Bedienung ---------- */
function download(name,text,type){
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
}
const confirmDel=new Set();
export function init(){
  const nav=$('#appnav');
  nav.addEventListener('click',e=>{const b=e.target.closest('[role=tab]');if(b)setView(b.dataset.view)});
  nav.addEventListener('keydown',e=>{if(!/^Arrow(Left|Right)$/.test(e.key))return;const L=[...nav.querySelectorAll('[role=tab]')],i=L.findIndex(b=>b.dataset.view===S.view);
    const n=L[(i+(e.key==='ArrowRight'?1:L.length-1))%L.length];setView(n.dataset.view);n.focus()});
  document.addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(b)setView(b.dataset.go)});
  $('#bookBody').addEventListener('click',e=>{const b=e.target.closest('button[data-id]');if(!b||b.disabled)return;if(isWorld(b.dataset.id))showWorld(b.dataset.id,true);else select(b.dataset.id,true)});
  setView('map');
  const T=$('#tours');
  T.addEventListener('toggle',e=>{const d=e.target;if(!d.classList?.contains('tour'))return;const id=d.dataset.id;
    if(d.open){open.add(id);const t=tours.find(x=>x.id===id);if(t)loadBig(t)}else open.delete(id)},true);
  T.addEventListener('change',e=>{const k=e.target.dataset.k,id=e.target.closest('.tour')?.dataset.id,t=tours.find(x=>x.id===id);if(!t||!k)return;
    t[k]=e.target.value;saveTours();if(k==='date'){open.add(id);e.target.blur();refresh();renderTours()}});
  T.addEventListener('focusout',()=>setTimeout(()=>{if(dirty&&S.view==='tours'&&!editing())renderTours()},0));
  T.addEventListener('input',e=>{if(e.target.dataset.k!=='note')return;const t=tours.find(x=>x.id===e.target.closest('.tour')?.dataset.id);if(t){t.note=e.target.value;saveTours()}});
  T.addEventListener('click',e=>{
    const b=e.target.closest('button[data-a]');if(!b)return;const id=b.closest('.tour').dataset.id,t=tours.find(x=>x.id===id);if(!t)return;
    const a=b.dataset.a,p=peakOf(t);
    if(a==='nodate'){t.date='';saveTours();refresh();renderTours()}
    if(a==='map'||a==='routes'){if(!S.peaks.some(x=>x.id===t.pid)){status(tx('Gipfeldaten sind noch nicht geladen.'));return}
      select(t.pid,true);if(a==='routes')findRoutes(S.sel)}
    if(a==='gpx'&&t.route)download(gpxName(`${t.name} ${t.date||''}`),routeGpx(p,t.route),'application/gpx+xml');
    if(a==='done'){climbed[t.pid]={date:t.date,note:t.note,name:t.name,ele:t.ele,...(t.route?{up:t.route.up}:{})};saveClimbed();refresh();renderTours();status(tx('{name} ist jetzt im Gipfelbuch.',{name:tourName(t)}))}
    if(a==='del'){
      if(!confirmDel.has(id)){confirmDel.add(id);b.textContent=tx('Wirklich entfernen?');b.classList.add('warn');setTimeout(()=>{confirmDel.delete(id);if(b.isConnected){b.textContent=tx('Entfernen');b.classList.remove('warn')}},4000);return}
      confirmDel.delete(id);removeTour(id);status(tx('Tour entfernt.'))}
  });
}
