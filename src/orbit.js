import {$} from './util.js';
import {S} from './state.js';
import {map} from './map.js';
import {closeCard,closeFilters} from './mobile.js';
import {lastDays,romeNow} from './sun.js';
import {LOC,t} from './i18n.js';

/* ---------- Satellitenbild von heute (NASA GIBS, täglich) ----------
   Echtfarbenbild der VIIRS-Satelliten vom frühen Nachmittag: Wolken, Schnee, Nebel in den Tälern.
   Die letzten 7 Tage zum Durchblättern; das heutige Bild gibt es erst einige Stunden nach dem Überflug.
   Jeder Tag ist eine eigene Ebene, alle laden sofort, damit das Blättern nicht wartet. */
const DAYS=7,OP=1,MAXZ=9;
const PRODUCTS=[['VIIRS_NOAA21_CorrectedReflectance_TrueColor','NOAA-21'],['VIIRS_NOAA20_CorrectedReflectance_TrueColor','NOAA-20'],['MODIS_Aqua_CorrectedReflectance_TrueColor','Aqua']];
const url=(prod,day)=>`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/${prod}/default/${day}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`;
const PROBE=[7,44,68];                                    // Kachel über Südtirol: hat der Tag schon Daten?
const O={on:false,days:[],i:0,ids:[],run:0};

/* Kachel ohne Daten ist (fast) schwarz */
async function hasData(prod,day){
  try{
    const r=await fetch(url(prod,day).replace('{z}/{y}/{x}',PROBE.join('/')));if(!r.ok)return false;
    const img=await createImageBitmap(await r.blob()),c=new OffscreenCanvas(32,32),cx=c.getContext('2d',{willReadFrequently:true});
    cx.drawImage(img,0,0,32,32);const d=cx.getImageData(0,0,32,32).data;let dark=0;
    for(let i=0;i<d.length;i+=4)if(d[i]+d[i+1]+d[i+2]<30)dark++;
    return dark<1024*0.5;
  }catch{return false}
}

const firstSym=()=>(map.getStyle().layers.find(l=>l.type==='symbol')||{}).id;
function drop(){for(const id of O.ids){map.getLayer(id)&&map.removeLayer(id);map.getSource(id)&&map.removeSource(id)}O.ids=[]}
function layers(){
  drop();if(!O.on||!O.days.length)return;
  const before=map.getLayer('hillshade')?'hillshade':firstSym();
  O.days.forEach((d,i)=>{
    const id='orb'+d.day;O.ids.push(id);
    map.addSource(id,{type:'raster',tiles:[url(d.prod,d.day)],tileSize:256,maxzoom:MAXZ,
      attribution:'Satellitenbild: <a href="https://earthdata.nasa.gov/gibs" target="_blank" rel="noopener">NASA EOSDIS GIBS</a>'});
    map.addLayer({id,type:'raster',source:id,paint:{'raster-opacity':i===O.i?OP:0,'raster-opacity-transition':{duration:0},'raster-fade-duration':0}},before);
  });
}
function show(i){
  if(!O.days.length)return;
  const old=O.ids[O.i];O.i=i;
  if(old&&map.getLayer(old))map.setPaintProperty(old,'raster-opacity',0);
  if(map.getLayer(O.ids[i]))map.setPaintProperty(O.ids[i],'raster-opacity',OP);
  render();
}
/* Schieber: links älter, rechts neuer (Tage sind neueste zuerst gespeichert) */
const sliderToIdx=v=>O.days.length-1-v;
function render(){
  const d=O.days[O.i];if(!d)return;
  $('#orT').max=O.days.length-1;$('#orT').value=O.days.length-1-O.i;
  const[y,m,dd]=d.day.split('-').map(Number),dt=new Date(y,m-1,dd);
  const k=lastDays(romeNow().iso,2).indexOf(d.day);
  $('#orDay').textContent=dt.toLocaleDateString(LOC,{weekday:'short',day:'numeric',month:'numeric'});
  $('#orInfo').textContent=[k===0?t('heute'):k===1?t('gestern'):'',t('{sat}, um die Mittagszeit',{sat:d.name})].filter(Boolean).join(' · ');
}

async function load(){
  const run=++O.run;
  $('#orDay').textContent='–';$('#orInfo').textContent=t('Suche die neuesten Bilder …');
  const days=lastDays(romeNow().iso,DAYS);
  /* je Tag das erste Produkt mit Daten über Südtirol */
  const found=await Promise.all(days.map(async day=>{for(const[prod,name]of PRODUCTS)if(await hasData(prod,day))return{day,prod,name};return null}));
  if(run!==O.run||!O.on)return;
  O.days=found.filter(Boolean);O.i=0;
  if(!O.days.length){$('#orInfo').textContent=t('Satellitenbilder gerade nicht erreichbar.');return}
  layers();render();
}

export function toggleOrbit(on=!O.on){
  if(on===O.on)return;
  O.on=on;S.orbit=on;document.body.classList.toggle('orbitmode',on);
  for(const b of document.querySelectorAll('#tOrbit'))b.setAttribute('aria-pressed',on);
  if(on){
    dispatchEvent(new CustomEvent('gk:tool',{detail:'orbit'}));
    closeFilters();closeCard();
    if(map.getZoom()>9.5)map.easeTo({zoom:8.5,duration:900});
    load();
  }else{O.run++;drop();O.days=[]}
}

export function init(){
  map.on('style.load',layers);
  $('#tOrbit').onclick=()=>toggleOrbit();
  $('#orX').onclick=()=>toggleOrbit(false);
  $('#orT').oninput=e=>show(sliderToIdx(+e.target.value));
  addEventListener('keydown',e=>{if(e.key==='Escape'&&O.on&&!e.target.closest('input,textarea,select'))toggleOrbit(false)});
  addEventListener('gk:view',e=>{if(e.detail!=='map'&&O.on)toggleOrbit(false)});
  addEventListener('gk:tool',e=>{if(e.detail!=='orbit'&&O.on)toggleOrbit(false)});
}
