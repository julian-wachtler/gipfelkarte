import {$,esc,fmt} from './util.js';
import {S} from './state.js';
import {map,pname} from './map.js';
import {fitPad} from './mobile.js';
import {distM} from './geo.js';
import {ask,workers} from './terrainpool.js';
import {topFar} from './panocalc.js';
import {dec,lang,t} from './i18n.js';

/* ---------- Weiteste Fernsicht ----------
   Welche hohen Alpengipfel (public/data/far.json, ab 2.800 m bis ~250 km) sind vom Gipfel aus über dem Gelände
   davor zu sehen – mit Erdkrümmung und Lichtbrechung. Die fünf weitesten stehen in der Gipfelkarte,
   eine Linie auf der Karte zeigt die Sichtlinie. */
const COL='#e8a317';
const done=new Map();                                     // Gipfel-ID → Ergebnis (bleibt bis zum Neuladen)
let farP=null,run=0;
const farList=()=>farP??=fetch(import.meta.env.BASE_URL+'data/far.json').then(r=>r.ok?r.json():Promise.reject(new Error(r.status)))
  .then(j=>j.peaks||[]).catch(e=>{farP=null;throw e});
const fname=q=>(lang==='it'&&q.it)||q.name;
const dirs=()=>t('N,NO,O,SO,S,SW,W,NW').split(',');

/* ---------- Karte: Sichtlinie ---------- */
function layers(){
  if(map.getSource('far'))return;
  map.addSource('far',{type:'geojson',data:{type:'FeatureCollection',features:[]}});
  map.addLayer({id:'far-case',type:'line',source:'far',filter:['==',['geometry-type'],'LineString'],layout:{'line-cap':'round'},paint:{'line-color':'#ffffff','line-width':5,'line-opacity':0.85}});
  map.addLayer({id:'far-line',type:'line',source:'far',filter:['==',['geometry-type'],'LineString'],layout:{'line-cap':'round'},paint:{'line-color':COL,'line-width':2.5,'line-dasharray':[2,1.5]}});
  map.addLayer({id:'far-pt',type:'circle',source:'far',filter:['==',['geometry-type'],'Point'],paint:{'circle-radius':6,'circle-color':COL,'circle-stroke-color':'#fff','circle-stroke-width':2}});
  map.addLayer({id:'far-label',type:'symbol',source:'far',filter:['==',['geometry-type'],'Point'],layout:{'text-field':['get','lbl'],'text-font':['Noto Sans Bold'],'text-size':13,
    'text-offset':[0,1],'text-anchor':'top','text-allow-overlap':true},paint:{'text-color':'#1d2a24','text-halo-color':'#fff','text-halo-width':2}});
}
function showLine(p,q){
  layers();
  map.getSource('far').setData({type:'FeatureCollection',features:[
    {type:'Feature',properties:{},geometry:{type:'LineString',coordinates:[[p.lon,p.lat],[q.lon,q.lat]]}},
    {type:'Feature',properties:{lbl:`${fname(q)} · ${dec(q.d/1000,0)} km`},geometry:{type:'Point',coordinates:[q.lon,q.lat]}}]});
  map.fitBounds([[Math.min(p.lon,q.lon),Math.min(p.lat,q.lat)],[Math.max(p.lon,q.lon),Math.max(p.lat,q.lat)]],{padding:fitPad(),pitch:0,bearing:0,duration:1400,maxZoom:10});
}
export function clearFar(){run++;map.getSource('far')?.setData({type:'FeatureCollection',features:[]})}

/* ---------- Gipfelkarte ---------- */
function render(p,res){
  const el=$('#far');if(!el||S.sel!==p)return;
  if(!res.length){el.innerHTML=`<p class="note">${esc(t('Von hier ist keiner der hohen Alpengipfel bis 250 km zu sehen.'))}</p>`;return}
  const[a,...rest]=res,row=(q,i)=>`<button type="button" class="farr" data-i="${i}"><b>${esc(fname(q))}</b> <span>${fmt(q.ele)} m</span><span class="farv">${dec(q.d/1000,0)} km · ${esc(dirs()[Math.round(q.az/45)%8])}</span></button>`;
  el.innerHTML=`<h3>${t('Weiteste Fernsicht')}</h3>
    <p class="farbig">${esc(t('Am weitesten: {name}, {km} km',{name:fname(a),km:dec(a.d/1000,0)}))}</p>
    <div class="farl">${[a,...rest].map(row).join('')}</div>
    <p class="note">${esc(t('Hohe Alpengipfel ab 2.800 m, gerechnet mit Erdkrümmung und Geländemodell – bei klarer Sicht.'))}</p>`;
}
export async function computeFar(p){
  const el=$('#far');if(!el)return;
  if(done.has(p.id)){const top=done.get(p.id);render(p,top);if(top[0])showLine(p,top[0]);return}
  const r=++run;
  el.innerHTML=`<p class="note">${esc(t('Rechne Sichtlinien bis 250 km …'))}</p>`;
  try{
    const list=(await farList()).filter(q=>distM(p.lon,p.lat,q.lon,q.lat)>2000);
    const res=await ask(workers()[0],{type:'far',lon:p.lon,lat:p.lat,h:p.ele+2,targets:list.map(q=>[q.lon,q.lat,q.ele])});
    if(r!==run)return;
    if(res.error)throw new Error(res.error);
    const top=topFar(res.vis,list);done.set(p.id,top);
    render(p,top);if(top[0])showLine(p,top[0]);
  }catch{if(r===run&&S.sel===p)el.innerHTML=`<p class="note">${esc(t('Fernsicht konnte nicht berechnet werden.'))}</p>`}
}

export function init(){
  map.on('style.load',layers);
  addEventListener('gk:cardclose',clearFar);
  $('#card').addEventListener('click',e=>{
    if(e.target.id==='farGo'&&S.sel){computeFar(S.sel);return}
    const b=e.target.closest('.farr');if(b&&S.sel){const q=done.get(S.sel.id)?.[+b.dataset.i];if(q)showLine(S.sel,q)}
  });
}
