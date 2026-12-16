import GEO from './data/geo.json';
import {$,esc,fmt} from './util.js';
import {AV,DIFF} from './config.js';
import {MUNI} from './geo.js';
import {S,climbed,saveClimbed,saveTours,status,tourFor,ui} from './state.js';
import {parseHash,peakUrl} from './permalink.js';
import {wmo} from './weather.js';
import {dayLength,hhmm,sunTimes} from './sun.js';
import {nearCams} from './webcams.js';
import {openPano} from './panorama.js';
import {clearFar} from './farview.js';
import {addTour,dayLabel,saveRoute,setView,showTour} from './tours.js';
import {altName,map,pname} from './map.js';
import {LOC,dec,t} from './i18n.js';
import {refresh} from './list.js';
import {downloadGpx,findRoutes,renderRoutes,setRoutesGeo} from './routes.js';
import {cardShown,closeCard,fitPad,flyPad} from './mobile.js';
import {delPhoto,getPhoto,photoUrl,putPhoto} from './photos.js';
import {ASPECTS,PROBLEMS,bandKey,inBand} from './avalcalc.js';

/* ---------- Detailkarte ---------- */
export const day=s=>new Date(s+'T12:00').toLocaleDateString(LOC,{weekday:'short'});
export function select(id,fly){
  const p=S.peaks.find(x=>x.id===id);if(!p)return;
  if(S.RT&&S.RT.pid!==p.id){S.RT=null;setRoutesGeo()}
  if(S.sel?.id!==p.id)clearFar();
  S.sel=p;
  if(S.view!=='map')setView('map');
  history.replaceState(history.state,'',peakUrl(location.href,p.id));
  if(map.getLayer('peak-sel'))map.setFilter('peak-sel',['==',['get','id'],p.id]);
  renderCard();refresh();cardShown(true);
  if(fly)map.flyTo({center:[p.lon,p.lat],zoom:13.2,padding:flyPad(),pitch:ui.d3?64:0,bearing:map.getBearing()+(Math.random()*60-30),duration:2600,essential:true});
  loadWeather(p);
}
/* Sonnenauf-/untergang am Gipfel (freier Horizont, Höhe berücksichtigt) */
export function sunLine(p,date){
  const s=sunTimes(date,p.lat,p.lon,p.ele),L=dayLength(s);if(!L)return'–';
  const h=`${Math.floor(L)}:${String(Math.round(L%1*60)).padStart(2,'0')}`;
  return`${hhmm(s.rise)}–${hhmm(s.set)} <span class="mut">· ${esc(t('{h} h Tag',{h}))}</span>`;
}
export function renderCard(){
  const p=S.sel,c=climbed[p.id],tr=tourFor(p.id);let wl='';
  /* gleicher Gipfel neu gezeichnet (z. B. nach Nachladen von Lawinen/Schnee): geladenes Wetter behalten */
  const keepWx=$('#card').dataset.pid===p.id?$('#wx')?.innerHTML:null;
  if(p.wiki){const[lang,...t]=p.wiki.split(':');wl=`<a href="https://${esc(lang)}.wikipedia.org/wiki/${encodeURIComponent(t.join(':').replace(/ /g,'_'))}" target="_blank" rel="noopener">Wikipedia</a>`}
  const d=p.d!=null?DIFF[p.d]:null,a=p.a!=null?AV[p.a]:null;
  const alt=altName(p);
  $('#card').innerHTML=`<div class="cgrip" id="cgrip" aria-hidden="true"></div><button class="x" id="cx" aria-label="${t('Schließen')}">×</button>
    <h2>${esc(pname(p))}</h2>${alt?`<div class="it">${esc(alt)}</div>`:''}
    <div class="big">${p.est?'≈ ':''}${fmt(p.ele)} <span>${t('m ü. M.')}</span></div>
    <div class="co">${esc(t('{lat}° N, {lon}° O',{lat:dec(p.lat,4),lon:dec(p.lon,4)}))}${p.est?' · '+t('Höhe aus Geländemodell geschätzt'):''}</div>
    <dl class="facts">
      <dt>${t('Tal')}</dt><dd>${esc(t(GEO.tals[p.t]))}</dd><dt>${t('Gemeinde')}</dt><dd>${esc(MUNI[p.m]?.n||'')}</dd>
      <dt>${t('Schwierigkeit')}</dt><dd>${d?`<span class="chip" style="background:${d[2]};color:${[6,5].includes(p.d)?'#fff':'#111'}">${esc(t(d[0]))}</span> ${esc(t(d[1]))}`:t('wird berechnet …')}</dd>
      <dt>${t('Lawinen')}</dt><dd>${a?`<span class="chip" style="background:${a[1]};color:${p.a===5?'#fff':'#111'}">${esc(t(a[0]))}</span>${p.ar?` · ${esc(p.ar)}`:''}`:t('keine Angabe')}</dd>
      <dt>${t('Schnee')}</dt><dd>${p.s==null?t('keine Angabe'):p.s>=5?esc(t('ca. {n} cm',{n:p.s})):t('schneefrei')}</dd>
      <dt>${t('Sonne heute')}</dt><dd>${sunLine(p,new Date())}</dd>
    </dl>
    ${avalProblems(p)}
    <div class="rt" id="rt"></div>
    <button class="rbtn panob" id="panoGo" type="button">${t('Panorama vom Gipfel')}</button>
    <div class="far" id="far"><button class="rbtn panob" id="farGo" type="button">${t('Weiteste Fernsicht')}</button></div>
    <div class="wx" id="wx">${t('Gipfelwetter wird geladen …')}</div>
    <div class="cams" id="cams"></div>
    <button class="climb ${c?'c':''}" id="climb">${c?t('✓ Bestiegen'):t('Als bestiegen markieren')}</button>
    ${c?`<div class="cl"><label>${t('Datum')}<input type="date" id="cd" value="${esc(c.date||'')}"></label><label>${t('Notiz')}<textarea id="cn" placeholder="${esc(t('Route, Wetter, mit wem …'))}">${esc(c.note||'')}</textarea></label>
      <div class="cph" id="cph"></div><input type="file" id="phIn" accept="image/*" hidden></div>`:''}
    ${tr?`<div class="plan on"><div class="plh"><b>${t('✓ In deinen Touren')}</b><button id="planOpen" type="button">${t('Öffnen')}</button></div>
      <label>${t('Tourdatum')}<input type="date" id="pd" value="${esc(tr.date)}"></label><small>${esc(planHint(tr.date))}</small></div>`
      :`<button class="planb" id="plan" type="button">${t('Tour planen')}</button>`}
    <div class="links">${wl}${p.id.startsWith('n')?`<a href="https://www.openstreetmap.org/node/${p.id.slice(1)}" target="_blank" rel="noopener">OpenStreetMap</a>`:''}
      <a href="https://avalanche.report" target="_blank" rel="noopener">${t('Lawinenreport')}</a><a href="https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lon}" target="_blank" rel="noopener">Google Maps</a><button class="share" id="share" type="button">${t('Link teilen')}</button></div>
    <p class="note">${t('Schwierigkeit aus den OSM-Wegen am Gipfel (leichtester Zustieg), Schnee aus Wettermodell – beides nur Orientierung, vor jeder Tour offizielle Quellen prüfen.')}</p>`;
  if(keepWx!=null)$('#wx').innerHTML=keepWx;
  $('#card').dataset.pid=p.id;$('#card').classList.add('show');renderRoutes();loadCams(p);if(c)loadPhoto(p);
}
/* Gipfelfoto im Gipfelbuch-Bereich der Karte */
async function loadPhoto(p){
  const blob=await getPhoto(p.id),el=$('#cph');if(!el||S.sel!==p)return;
  const url=photoUrl(p.id,blob);
  el.innerHTML=url?`<img src="${url}" alt="${esc(t('Dein Foto vom {name}',{name:pname(p)}))}">
      <div class="phb"><button id="phAdd" type="button">${t('Foto ändern')}</button><button id="phDel" type="button">${t('Foto entfernen')}</button></div>`
    :`<button id="phAdd" class="phadd" type="button">${t('Foto hinzufügen')}</button>`;
}
/* Lawinenprobleme der Region mit Hangrichtungs-Rose (kritische Richtungen rot) */
function rose(asp){
  const on=new Set(asp?.length?asp:ASPECTS),pt=(a,r)=>`${(20+r*Math.sin(a)).toFixed(1)},${(20-r*Math.cos(a)).toFixed(1)}`;
  return`<svg class="rose" viewBox="0 0 40 40" aria-hidden="true">${ASPECTS.map((k,i)=>{const a=(i*45-22.5)*Math.PI/180,b=(i*45+22.5)*Math.PI/180;
    return`<path d="M20,20L${pt(a,18)}A18,18 0 0 1 ${pt(b,18)}Z" class="${on.has(k)?'on':''}"/>`}).join('')}<text x="20" y="6.5">N</text></svg>`;
}
function avalProblems(p){
  if(!p.ap?.length)return'';
  const dirs=t('N,NO,O,SO,S,SW,W,NW').split(',');
  return`<div class="avp"><h3>${t('Lawinenprobleme')}</h3>${p.ap.map(pr=>{
    const[k,v]=bandKey(pr.elevation),asp=pr.aspects?.length?ASPECTS.filter(a=>pr.aspects.includes(a)).map(a=>dirs[ASPECTS.indexOf(a)]).join(', '):t('alle Richtungen');
    return`<div class="avpi">${rose(pr.aspects)}<div><b>${esc(t(PROBLEMS[pr.problemType]))}</b>
      <small>${esc(t(k,v))} · ${esc(asp)}</small>${inBand(p.ele,pr.elevation)?`<small class="hit">${t('betrifft die Gipfelhöhe')}</small>`:''}</div></div>`}).join('')}
    <small class="tmut">${t('Rot: kritische Hangrichtungen. Auf der Karte zeigt „Lawinen-Gefahrenstellen“ die passenden Hänge.')}</small></div>`;
}
const planHint=d=>d?t('{day} – Wetter dazu im Touren-Tab',{day:dayLabel(d)}):t('ohne Datum = Wunschliste');
/* Webcams (foto-webcam.eu, vorab geladen nach public/data/webcams.json) */
let camsP=null;
const camList=()=>camsP??=fetch(import.meta.env.BASE_URL+'data/webcams.json').then(r=>r.ok?r.json():{cams:[]}).then(j=>j.cams||[]).catch(()=>{camsP=null;return[]});
export async function loadCams(p){
  const L=nearCams(p,await camList());const el=$('#cams');if(!el||S.sel!==p)return;
  if(!L.length){el.innerHTML='';return}
  const v=Math.floor(Date.now()/6e5);
  el.innerHTML=`<h3>${t('Webcams in der Nähe')}</h3><div class="camg">${L.map(({cam:c,d,looks})=>`<a href="${esc(c.link)}" target="_blank" rel="noopener" class="cam">
    <img src="${esc(c.img)}?v=${v}" alt="Webcam ${esc(c.name)}" loading="lazy" decoding="async" width="400" height="225" onerror="this.closest('.cam').classList.add('noimg')">
    <b>${esc(c.name)}</b><small>${dec(d/1000)} km${looks?' · '+t('blickt Richtung Gipfel'):''}</small></a>`).join('')}</div>
    <p class="note">${t('Bilder: foto-webcam.eu und Partner – antippen für die Webcam-Seite.')}</p>`;
}
export async function loadWeather(p){
  const u=`https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lon}&elevation=${p.ele}&current=temperature_2m,apparent_temperature,wind_speed_10m,wind_gusts_10m,weather_code&hourly=freezing_level_height&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=3&timezone=Europe%2FRome`;
  try{
    const d=await(await fetch(u)).json();if(S.sel!==p)return;
    const cur=d.current,hi=d.hourly.time.indexOf(cur.time.slice(0,13)+':00'),fz=hi>=0?d.hourly.freezing_level_height[hi]:null;
    $('#wx').innerHTML=`<div class="now"><span class="num">${Math.round(cur.temperature_2m)}°</span><span>${esc(t(wmo(cur.weather_code)))} · ${t('gefühlt')} ${Math.round(cur.apparent_temperature)}°</span></div>
      <div>${esc(t('Wind {w} km/h, Böen {g} km/h',{w:Math.round(cur.wind_speed_10m),g:Math.round(cur.wind_gusts_10m)}))}${fz!=null?` · ${t('Nullgradgrenze')} ${fmt(fz)} m`:''}</div>
      <div class="days">${d.daily.time.map((x,i)=>`<div><b>${day(x)}</b>${esc(t(wmo(d.daily.weather_code[i])))}<br>${Math.round(d.daily.temperature_2m_min[i])}° / ${Math.round(d.daily.temperature_2m_max[i])}° · ${d.daily.precipitation_probability_max[i]??0} %</div>`).join('')}</div>`;
  }catch{if(S.sel===p)$('#wx').textContent=t('Gipfelwetter gerade nicht erreichbar.')}
}

/* Link auf den Gipfel teilen: Teilen-Menü am Handy, sonst in die Zwischenablage */
export async function sharePeak(p){
  const url=peakUrl(location.href,p.id);
  if(navigator.share){try{await navigator.share({title:`${pname(p)} – ${t('Gipfelkarte Südtirol')}`,url});return}catch(e){if(e.name==='AbortError')return}}
  try{await navigator.clipboard.writeText(url);status(t('Link kopiert.'))}catch{status(url)}
}
/* #g=<id> in der Adresse öffnet den Gipfel */
export function openFromHash(){
  const id=parseHash(location.hash).g;if(!id||S.sel?.id===id||!S.peaks.length)return;
  if(S.peaks.some(p=>p.id===id))select(id,true);else{status(t('Der Gipfel aus dem Link wurde nicht gefunden.'));if(S.sel)history.replaceState(history.state,'',peakUrl(location.href,S.sel.id))}
}

export function init(){
addEventListener('gk:peaks',openFromHash);
addEventListener('hashchange',openFromHash);
$('#card').addEventListener('click',e=>{
  if(e.target.id==='cx'){closeCard();return;$('#card').classList.remove('show');S.sel=null;S.RT=null;setRoutesGeo();map.getLayer('peak-sel')&&map.setFilter('peak-sel',['==',['get','id'],'']);refresh();return}
  if(e.target.closest('#rtGo')){findRoutes(S.sel);return}
  if(e.target.closest('#rtGpx')){downloadGpx();return}
  if(e.target.id==='share'){sharePeak(S.sel);return}
  if(e.target.id==='phAdd'){$('#phIn').click();return}
  if(e.target.id==='phDel'){                                // zweimal tippen, damit kein Foto aus Versehen verloren geht
    if(!e.target.dataset.sure){e.target.dataset.sure='1';e.target.textContent=t('Wirklich entfernen?');return}
    const p=S.sel;delPhoto(p.id).then(()=>loadPhoto(p)).catch(()=>status(t('Foto konnte nicht entfernt werden.')));return}
  if(e.target.id==='panoGo'){openPano(S.sel);return}
  if(e.target.closest('#rtSave')){saveRoute(S.sel);renderRoutes();status(t('Route für die Tour gemerkt.'));return}
  if(e.target.id==='plan'){addTour(S.sel);renderCard();$('#pd')?.focus({preventScroll:true});return}
  if(e.target.id==='planOpen'){showTour(tourFor(S.sel.id).id);return}
  const rr=e.target.closest('.rr');if(rr){S.RT.sel=+rr.dataset.r;setRoutesGeo();renderRoutes();
    const c=S.RT.list[S.RT.sel].coords,b=c.reduce((a,[x,y])=>[Math.min(a[0],x),Math.min(a[1],y),Math.max(a[2],x),Math.max(a[3],y)],[1e9,1e9,-1e9,-1e9]);
    map.fitBounds([[b[0],b[1]],[b[2],b[3]]],{padding:fitPad(),pitch:ui.d3?55:0,duration:1200});return}
  if(e.target.id==='climb'){
    if(climbed[S.sel.id])delete climbed[S.sel.id];
    else{const t=new Date();climbed[S.sel.id]={date:`${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,'0')}-${String(t.getDate()).padStart(2,'0')}`,note:'',name:S.sel.name,ele:S.sel.ele}}
    saveClimbed();renderCard();refresh();
  }
});
$('#card').addEventListener('change',async e=>{
  if(e.target.id==='phIn'&&S.sel){
    const p=S.sel,f=e.target.files[0];e.target.value='';if(!f)return;
    status(t('Foto wird gespeichert …'));
    try{await putPhoto(p.id,f);status(t('Foto gespeichert – nur auf diesem Gerät.'));loadPhoto(p)}
    catch{status(t('Foto konnte nicht gespeichert werden.'))}
    return;
  }
  if(e.target.id!=='pd'||!S.sel)return;const tour=tourFor(S.sel.id);if(!tour)return;
  tour.date=e.target.value;saveTours();const sm=e.target.closest('.plan').querySelector('small');
  sm.textContent=planHint(tour.date);refresh();
});
$('#card').addEventListener('input',e=>{
  if(!S.sel||!climbed[S.sel.id])return;
  if(e.target.id==='cd')climbed[S.sel.id].date=e.target.value;
  if(e.target.id==='cn')climbed[S.sel.id].note=e.target.value;
  saveClimbed();
});


}
