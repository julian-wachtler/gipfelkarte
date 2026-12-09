import GEO from './data/geo.json';
import {$,esc,fmt} from './util.js';
import {AV,DIFF} from './config.js';
import {MUNI} from './geo.js';
import {S,climbed,saveClimbed,status,ui} from './state.js';
import {parseHash,peakUrl} from './permalink.js';
import {map,pname} from './map.js';
import {refresh} from './list.js';
import {downloadGpx,findRoutes,renderRoutes,setRoutesGeo} from './routes.js';
import {cardShown,closeCard,fitPad} from './mobile.js';

/* ---------- Detailkarte ---------- */
export const wmo=c=>c===0?'Klar':c===1?'Überwiegend klar':c===2?'Teils bewölkt':c===3?'Bedeckt':c<=48?'Nebel':c<=57?'Nieselregen':c<=67?'Regen':c<=77?'Schnee':c<=82?'Regenschauer':c<=86?'Schneeschauer':'Gewitter';
export const day=s=>new Date(s+'T12:00').toLocaleDateString('de-DE',{weekday:'short'});
export function select(id,fly){
  const p=S.peaks.find(x=>x.id===id);if(!p)return;
  if(S.RT&&S.RT.pid!==p.id){S.RT=null;setRoutesGeo()}
  S.sel=p;
  history.replaceState(history.state,'',peakUrl(location.href,p.id));
  if(map.getLayer('peak-sel'))map.setFilter('peak-sel',['==',['get','id'],p.id]);
  renderCard();refresh();cardShown(true);
  if(fly)map.flyTo({center:[p.lon,p.lat],zoom:13.2,pitch:ui.d3?64:0,bearing:map.getBearing()+(Math.random()*60-30),duration:2600,essential:true});
  loadWeather(p);
}
export function renderCard(){
  const p=S.sel,c=climbed[p.id];let wl='';
  if(p.wiki){const[lang,...t]=p.wiki.split(':');wl=`<a href="https://${esc(lang)}.wikipedia.org/wiki/${encodeURIComponent(t.join(':').replace(/ /g,'_'))}" target="_blank" rel="noopener">Wikipedia</a>`}
  const d=p.d!=null?DIFF[p.d]:null,a=p.a!=null?AV[p.a]:null;
  $('#card').innerHTML=`<div class="cgrip" id="cgrip" aria-hidden="true"></div><button class="x" id="cx" aria-label="Schließen">×</button>
    <h2>${esc(pname(p))}</h2>${p.it?`<div class="it">${esc(p.it)}</div>`:''}
    <div class="big">${p.est?'≈ ':''}${fmt(p.ele)} <span>m ü. M.</span></div>
    <div class="co">${p.lat.toFixed(4)}° N, ${p.lon.toFixed(4)}° O${p.est?' · Höhe aus Geländemodell geschätzt':''}</div>
    <dl class="facts">
      <dt>Tal</dt><dd>${esc(GEO.tals[p.t])}</dd><dt>Gemeinde</dt><dd>${esc(MUNI[p.m]?.n||'')}</dd>
      <dt>Schwierigkeit</dt><dd>${d?`<span class="chip" style="background:${d[2]};color:${[6,5].includes(p.d)?'#fff':'#111'}">${esc(d[0])}</span> ${esc(d[1])}`:'wird berechnet …'}</dd>
      <dt>Lawinen</dt><dd>${a?`<span class="chip" style="background:${a[1]};color:${p.a===5?'#fff':'#111'}">${esc(a[0])}</span>${p.ar?` · ${esc(p.ar)}`:''}`:'keine Angabe'}</dd>
      <dt>Schnee</dt><dd>${p.s==null?'keine Angabe':p.s>=5?`ca. ${p.s} cm`:'schneefrei'}</dd>
    </dl>
    <div class="rt" id="rt"></div>
    <div class="wx" id="wx">Gipfelwetter wird geladen …</div>
    <button class="climb ${c?'c':''}" id="climb">${c?'✓ Bestiegen':'Als bestiegen markieren'}</button>
    ${c?`<div class="cl"><label>Datum<input type="date" id="cd" value="${esc(c.date||'')}"></label><label>Notiz<textarea id="cn" placeholder="Route, Wetter, mit wem …">${esc(c.note||'')}</textarea></label></div>`:''}
    <div class="links">${wl}${p.id.startsWith('n')?`<a href="https://www.openstreetmap.org/node/${p.id.slice(1)}" target="_blank" rel="noopener">OpenStreetMap</a>`:''}
      <a href="https://avalanche.report" target="_blank" rel="noopener">Lawinenreport</a><a href="https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lon}" target="_blank" rel="noopener">Google Maps</a><button class="share" id="share" type="button">Link teilen</button></div>
    <p class="note">Schwierigkeit aus den OSM-Wegen am Gipfel (leichtester Zustieg), Schnee aus Wettermodell – beides nur Orientierung, vor jeder Tour offizielle Quellen prüfen.</p>`;
  $('#card').classList.add('show');renderRoutes();
}
export async function loadWeather(p){
  const u=`https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lon}&elevation=${p.ele}&current=temperature_2m,apparent_temperature,wind_speed_10m,wind_gusts_10m,weather_code&hourly=freezing_level_height&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=3&timezone=Europe%2FRome`;
  try{
    const d=await(await fetch(u)).json();if(S.sel!==p)return;
    const cur=d.current,hi=d.hourly.time.indexOf(cur.time.slice(0,13)+':00'),fz=hi>=0?d.hourly.freezing_level_height[hi]:null;
    $('#wx').innerHTML=`<div class="now"><span class="num">${Math.round(cur.temperature_2m)}°</span><span>${esc(wmo(cur.weather_code))} · gefühlt ${Math.round(cur.apparent_temperature)}°</span></div>
      <div>Wind ${Math.round(cur.wind_speed_10m)} km/h, Böen ${Math.round(cur.wind_gusts_10m)} km/h${fz!=null?` · Nullgradgrenze ${fmt(fz)} m`:''}</div>
      <div class="days">${d.daily.time.map((t,i)=>`<div><b>${day(t)}</b>${esc(wmo(d.daily.weather_code[i]))}<br>${Math.round(d.daily.temperature_2m_min[i])}° / ${Math.round(d.daily.temperature_2m_max[i])}° · ${d.daily.precipitation_probability_max[i]??0} %</div>`).join('')}</div>`;
  }catch{if(S.sel===p)$('#wx').textContent='Gipfelwetter gerade nicht erreichbar.'}
}

/* Link auf den Gipfel teilen: Teilen-Menü am Handy, sonst in die Zwischenablage */
export async function sharePeak(p){
  const url=peakUrl(location.href,p.id);
  if(navigator.share){try{await navigator.share({title:`${pname(p)} – Gipfelkarte Südtirol`,url});return}catch(e){if(e.name==='AbortError')return}}
  try{await navigator.clipboard.writeText(url);status('Link kopiert.')}catch{status(url)}
}
/* #g=<id> in der Adresse öffnet den Gipfel */
export function openFromHash(){
  const id=parseHash(location.hash).g;if(!id||S.sel?.id===id||!S.peaks.length)return;
  if(S.peaks.some(p=>p.id===id))select(id,true);else{status('Der Gipfel aus dem Link wurde nicht gefunden.');if(S.sel)history.replaceState(history.state,'',peakUrl(location.href,S.sel.id))}
}

export function init(){
addEventListener('gk:peaks',openFromHash);
addEventListener('hashchange',openFromHash);
$('#card').addEventListener('click',e=>{
  if(e.target.id==='cx'){closeCard();return;$('#card').classList.remove('show');S.sel=null;S.RT=null;setRoutesGeo();map.getLayer('peak-sel')&&map.setFilter('peak-sel',['==',['get','id'],'']);refresh();return}
  if(e.target.closest('#rtGo')){findRoutes(S.sel);return}
  if(e.target.closest('#rtGpx')){downloadGpx();return}
  if(e.target.id==='share'){sharePeak(S.sel);return}
  const rr=e.target.closest('.rr');if(rr){S.RT.sel=+rr.dataset.r;setRoutesGeo();renderRoutes();
    const c=S.RT.list[S.RT.sel].coords,b=c.reduce((a,[x,y])=>[Math.min(a[0],x),Math.min(a[1],y),Math.max(a[2],x),Math.max(a[3],y)],[1e9,1e9,-1e9,-1e9]);
    map.fitBounds([[b[0],b[1]],[b[2],b[3]]],{padding:fitPad(),pitch:ui.d3?55:0,duration:1200});return}
  if(e.target.id==='climb'){
    if(climbed[S.sel.id])delete climbed[S.sel.id];
    else{const t=new Date();climbed[S.sel.id]={date:`${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,'0')}-${String(t.getDate()).padStart(2,'0')}`,note:'',name:S.sel.name,ele:S.sel.ele}}
    saveClimbed();const w=$('#wx').innerHTML;renderCard();$('#wx').innerHTML=w;refresh();
  }
});
$('#card').addEventListener('input',e=>{
  if(!S.sel||!climbed[S.sel.id])return;
  if(e.target.id==='cd')climbed[S.sel.id].date=e.target.value;
  if(e.target.id==='cn')climbed[S.sel.id].note=e.target.value;
  saveClimbed();
});


}
