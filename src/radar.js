import {$} from './util.js';
import {S,status} from './state.js';
import {map} from './map.js';
import {closeCard,closeFilters} from './mobile.js';
import {hhmm} from './sun.js';
import {t} from './i18n.js';

/* ---------- Regenradar (RainViewer) ----------
   Niederschlag der letzten ~2 Stunden in 10-Minuten-Schritten. Jedes Bild ist eine eigene Ebene,
   alle laden sofort (unsichtbar), damit das Abspielen nicht auf Kacheln wartet.
   RainViewer liefert kostenlos nur bis Zoom 7 – die Karte vergrößert die Kacheln, das Radar ist ohnehin ~1 km grob. */
const API='https://api.rainviewer.com/public/weather-maps.json';
const OP=0.72,FRAME_MS=600,LAST_MS=1800,REFRESH_MS=5*60e3;
const R={on:false,frames:[],host:'',i:0,playing:false,timer:0,refresh:0,ids:[]};

const firstSym=()=>(map.getStyle().layers.find(l=>l.type==='symbol')||{}).id;
function drop(){for(const id of R.ids){map.getLayer(id)&&map.removeLayer(id);map.getSource(id)&&map.removeSource(id)}R.ids=[]}
function layers(){
  drop();if(!R.on||!R.frames.length)return;
  const before=firstSym();
  R.frames.forEach((f,i)=>{
    const id='rv'+f.time;R.ids.push(id);
    map.addSource(id,{type:'raster',tiles:[`${R.host}${f.path}/512/{z}/{x}/{y}/2/1_1.png`],tileSize:512,maxzoom:7,
      attribution:'Radar © <a href="https://www.rainviewer.com" target="_blank" rel="noopener">RainViewer</a>'});
    map.addLayer({id,type:'raster',source:id,paint:{'raster-opacity':i===R.i?OP:0,'raster-opacity-transition':{duration:0},'raster-fade-duration':0}},before);
  });
}
function show(i){
  if(!R.frames.length)return;
  const old=R.ids[R.i];R.i=i;
  if(old&&map.getLayer(old))map.setPaintProperty(old,'raster-opacity',0);
  if(map.getLayer(R.ids[i]))map.setPaintProperty(R.ids[i],'raster-opacity',OP);
  render();
}

async function load(){
  try{
    const j=await(await fetch(API,{cache:'no-store'})).json();
    const fr=[...(j.radar?.past||[]),...(j.radar?.nowcast||[])];
    if(!fr.length)throw new Error('leer');
    const same=fr.length===R.frames.length&&fr.every((f,i)=>f.path===R.frames[i].path);
    if(!R.on||same)return;
    const atEnd=R.i>=R.frames.length-1;
    R.host=j.host;R.frames=fr;R.i=atEnd||R.i>=fr.length?fr.length-1:R.i;
    $('#rvT').max=fr.length-1;
    layers();render();
  }catch{if(R.on){$('#rvInfo').textContent=t('Regenradar gerade nicht erreichbar.');status(t('Regenradar gerade nicht erreichbar.'))}}
}

/* ---------- Abspielen ---------- */
function tick(){
  if(!R.playing)return;
  const n=R.frames.length,i=R.i>=n-1?0:R.i+1;show(i);
  R.timer=setTimeout(tick,i===n-1?LAST_MS:FRAME_MS);
}
function play(on){
  R.playing=on;clearTimeout(R.timer);
  $('#rvPlay').setAttribute('aria-pressed',on);$('#rvPlay').textContent=on?t('Pause'):t('Abspielen');
  if(on)tick();
}

function render(){
  const f=R.frames[R.i];if(!f)return;
  $('#rvT').value=R.i;
  const d=new Date(f.time*1000),ago=Math.round((Date.now()-d)/6e4);
  $('#rvTime').textContent=hhmm(d);
  $('#rvInfo').textContent=f.time*1000>Date.now()?t('Vorhersage'):ago<=10?t('aktuell'):t('vor {n} min',{n:ago});
}

export function toggleRadar(on=!R.on){
  if(on===R.on)return;
  R.on=on;S.radar=on;document.body.classList.toggle('radarmode',on);
  for(const b of document.querySelectorAll('#tRadar,#fRadar'))b.setAttribute('aria-pressed',on);
  if(on){
    dispatchEvent(new CustomEvent('gk:tool',{detail:'radar'}));
    closeFilters();closeCard();
    $('#rvTime').textContent='–';$('#rvInfo').textContent=t('Lade Radar …');
    if(map.getZoom()>9)map.easeTo({zoom:8,pitch:Math.min(map.getPitch(),40),duration:900});
    R.frames=[];load();
    R.refresh=setInterval(load,REFRESH_MS);
  }else{
    play(false);clearInterval(R.refresh);drop();R.frames=[];
  }
}

export function init(){
  map.on('style.load',layers);
  for(const id of['#tRadar','#fRadar'])$(id).onclick=()=>toggleRadar();
  $('#rvX').onclick=()=>toggleRadar(false);
  $('#rvT').oninput=e=>{play(false);show(+e.target.value)};
  $('#rvPlay').onclick=()=>play(!R.playing);
  addEventListener('keydown',e=>{if(e.key==='Escape'&&R.on&&!e.target.closest('input,textarea,select'))toggleRadar(false)});
  addEventListener('gk:view',e=>{if(e.detail!=='map'&&R.on)toggleRadar(false)});
  addEventListener('gk:tool',e=>{if(e.detail!=='radar'&&R.on)toggleRadar(false)});
}
