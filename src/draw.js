import {$,esc,fmt,store} from './util.js';
import {distM} from './geo.js';
import {S} from './state.js';
import {map} from './map.js';
import {overpass} from './data/peaks.js';
import {demLoad,eleAt} from './dem.js';
import {CAR,FOOT,fmtT,profileSvg} from './routes.js';
import {shortest,trackStats} from './drawcalc.js';
import {gpxName,toGpx} from './gpx.js';
import {LOC,dec,t} from './i18n.js';

/* ---------- Eigene Route zeichnen ----------
   Punkte auf die Karte tippen; zwischen zwei Punkten folgt die Route dem kürzesten Weg (Gehzeit) über
   Wege und Straßen aus OSM. Ohne Weg dazwischen wird gerade verbunden (gestrichelt, „weglos“).
   Die Route bleibt auf dem Gerät gespeichert, bis sie gelöscht wird. */
const SNAP=250,MAX_SEG=15000,PAD=0.012,COL='#8a45b0';
const D={on:false,pts:[],segs:[],busy:false};       // segs[i]: Strecke von pts[i] zu pts[i+1]: {coords,eles,way}
const N=new Map(),boxes=[];                          // Wegenetz (wächst mit) und schon geladene Ausschnitte

/* ---------- Wegenetz ---------- */
const covered=b=>boxes.some(x=>x[0]<=b[0]&&x[1]<=b[1]&&x[2]>=b[2]&&x[3]>=b[3]);
async function ensureNet(b){
  b=[b[0]-PAD/Math.cos(b[1]*Math.PI/180),b[1]-PAD,b[2]+PAD/Math.cos(b[1]*Math.PI/180),b[3]+PAD];
  if(covered(b))return;
  const el=await overpass(`[out:json][timeout:60];way["highway"~"^(path|footway|track|steps|bridleway|via_ferrata|pedestrian|unclassified|tertiary|secondary|primary|residential|living_street|service|tertiary_link|secondary_link)$"](${b[1]},${b[0]},${b[3]},${b[2]});out geom;`,'Wege',90000);
  await demLoad(b[0],b[1],b[2],b[3],12);
  const node=(id,g)=>{let n=N.get(id);if(!n){n={id,lon:g.lon,lat:g.lat,ele:eleAt(g.lon,g.lat,12)??0,adj:[]};N.set(id,n)}return n};
  for(const e of el){
    const tg=e.tags||{},hw=tg.highway;if(e.type!=='way'||!e.geometry||!e.nodes)continue;
    if(!FOOT.test(hw)&&!CAR.test(hw)||/^(private|no)$/.test(tg.foot||'')||/^(private|no)$/.test(tg.access||'')&&!FOOT.test(hw))continue;
    for(let i=1;i<e.nodes.length;i++){
      if(!e.geometry[i]||!e.geometry[i-1])continue;
      const a=node(e.nodes[i-1],e.geometry[i-1]),c=node(e.nodes[i],e.geometry[i]);
      if(a.adj.some(([v])=>v===c))continue;                 // Kante schon aus einem früheren Ausschnitt
      const w={len:distM(a.lon,a.lat,c.lon,c.lat)};a.adj.push([c,w]);c.adj.push([a,w]);
    }
  }
  boxes.push(b);
}
function nearest([lon,lat]){
  let best=null,bd=SNAP;
  for(const n of N.values()){if(!n.adj.length)continue;const d=distM(lon,lat,n.lon,n.lat);if(d<bd){bd=d;best=n}}
  return best;
}
const ele=ll=>eleAt(ll[0],ll[1],12)??0;

/* Strecke zwischen zwei Punkten: über das Wegenetz oder gerade */
async function segment(a,b){
  const straight=async()=>{await demLoad(Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0]),Math.max(a[1],b[1]),12);
    const n=Math.max(1,Math.ceil(distM(a[0],a[1],b[0],b[1])/50)),coords=[];
    for(let i=0;i<=n;i++)coords.push([a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n]);
    return{coords,eles:coords.map(ele),way:false}};
  if(distM(a[0],a[1],b[0],b[1])>MAX_SEG)return straight();
  await ensureNet([Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0]),Math.max(a[1],b[1])]);
  const na=nearest(a),nb=nearest(b),path=na&&nb?shortest(na,nb):null;
  if(!path)return straight();
  const coords=[a,...path.map(n=>[n.lon,n.lat]),b];
  return{coords,eles:[ele(a),...path.map(n=>n.ele),ele(b)],way:true};
}

/* ---------- Karte ---------- */
function geo(){
  return{type:'FeatureCollection',features:[
    ...D.segs.map(s=>({type:'Feature',properties:{way:s.way},geometry:{type:'LineString',coordinates:s.coords}})),
    ...D.pts.map((p,i)=>({type:'Feature',properties:{n:i===0?'S':String(i)},geometry:{type:'Point',coordinates:p}}))]};
}
function layers(){
  if(map.getSource('draw'))return;
  map.addSource('draw',{type:'geojson',data:geo()});
  const ln=['==',['geometry-type'],'LineString'];
  map.addLayer({id:'draw-case',type:'line',source:'draw',filter:ln,layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':'#ffffff','line-width':8,'line-opacity':0.9}});
  map.addLayer({id:'draw-line',type:'line',source:'draw',filter:['all',ln,['get','way']],layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':COL,'line-width':4.5}});
  map.addLayer({id:'draw-off',type:'line',source:'draw',filter:['all',ln,['!',['get','way']]],paint:{'line-color':COL,'line-width':4,'line-dasharray':[1.2,1.2]}});
  map.addLayer({id:'draw-pt',type:'circle',source:'draw',filter:['==',['geometry-type'],'Point'],paint:{'circle-radius':9,'circle-color':COL,'circle-stroke-color':'#fff','circle-stroke-width':2.5}});
  map.addLayer({id:'draw-num',type:'symbol',source:'draw',filter:['==',['geometry-type'],'Point'],layout:{'text-field':['get','n'],'text-font':['Noto Sans Bold'],'text-size':11,'text-allow-overlap':true,'text-ignore-placement':true},paint:{'text-color':'#fff'}});
}
const show=v=>{for(const l of['draw-case','draw-line','draw-off','draw-pt','draw-num'])map.getLayer(l)&&map.setLayoutProperty(l,'visibility',v?'visible':'none')};
function update(){layers();map.getSource('draw').setData(geo());save();render()}

/* ---------- Ablauf ---------- */
const save=()=>store.set('gk.draw',{pts:D.pts,segs:D.segs});
function track(){
  const coords=[],eles=[];
  D.segs.forEach((s,i)=>{const k=i?1:0;coords.push(...s.coords.slice(k));eles.push(...s.eles.slice(k))});
  return{coords,eles};
}
async function addPoint(ll){
  if(D.busy)return;
  D.pts.push(ll);
  if(D.pts.length===1){update();return}
  D.busy=true;say(t('Suche Weg …'));update();                 // Punkt gleich zeigen, Strecke folgt
  try{D.segs.push(await segment(D.pts[D.pts.length-2],ll));say(D.segs.at(-1).way?'':t('Kein Weg gefunden – gerade verbunden (gestrichelt).'))}
  catch(e){D.pts.pop();say(t('Wege konnten nicht geladen werden ({e}).',{e:String(e.message||e).slice(0,120)}))}
  D.busy=false;update();
}
function undo(){if(D.busy||!D.pts.length)return;D.pts.pop();D.segs.length=Math.max(0,D.pts.length-1);say('');update()}
function clear(){
  if(D.busy)return;const b=$('#dClear');
  if(!b.dataset.sure){b.dataset.sure='1';b.textContent=t('Sicher?');return}   // zweimal tippen
  D.pts=[];D.segs=[];say('');update();
}
function gpx(){
  const{coords,eles}=track();if(coords.length<2)return;
  const s=trackStats(coords,eles),name=`${t('Eigene Route')} ${new Date().toLocaleDateString(LOC)}`;
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([toGpx({name,desc:`${fmtT(s.t)} h · ↑ ${fmt(s.up)} ${t('Hm')} · ↓ ${fmt(s.dn)} ${t('Hm')} · ${dec(s.km)} km`,coords,eles,
    start:{coord:coords[0],ele:eles[0],name:t('Start')},peak:{coord:coords.at(-1),ele:eles.at(-1),name:t('Ziel')}})],{type:'application/gpx+xml'}));
  a.download=gpxName(name);document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
}

/* Kartenrand um die Zeichenleiste */
function drawPad(){
  const r=$('#draw').getBoundingClientRect(),m=innerWidth<=700;
  return m?{top:r.bottom+20,bottom:110,left:30,right:80}:{top:40,bottom:40,left:r.right+40,right:80};
}
/* ---------- Darstellung ---------- */
function say(text){const el=$('#dSay');if(el)el.textContent=text}
function render(){
  const{coords,eles}=track(),has=coords.length>1;
  $('#dStats').innerHTML=has?(()=>{const s=trackStats(coords,eles);
      return`<p class="dmeta"><b>${fmtT(s.t)} h</b> · ↑ ${fmt(s.up)} ${t('Hm')} · ↓ ${fmt(s.dn)} ${t('Hm')} · ${dec(s.km)} km</p>`+profileSvg({...s,col:COL,from:t('Start')})})()
    :`<p class="qhint">${esc(t(D.pts.length?'Tippe den nächsten Punkt an.':'Tippe Punkte auf die Karte – die Route folgt Wegen und Straßen.'))}</p>`;
  const c=$('#dClear');delete c.dataset.sure;c.textContent=t('Löschen');
  $('#dUndo').disabled=D.busy||!D.pts.length;$('#dClear').disabled=D.busy||!D.pts.length;$('#dGpx').disabled=D.busy||!has;
  $('#draw').setAttribute('aria-busy',D.busy);
}
export function toggleDraw(on=!D.on){
  D.on=on;S.drawing=on;document.body.classList.toggle('drawing',on);
  for(const b of document.querySelectorAll('#tDraw,#fDraw'))b.setAttribute('aria-pressed',on);
  if(on){dispatchEvent(new CustomEvent('gk:tool',{detail:'draw'}));layers();show(true);render();
    /* gespeicherte Route wieder ins Bild holen */
    const{coords}=track();if(coords.length>1){const b=coords.reduce((a,[x,y])=>[Math.min(a[0],x),Math.min(a[1],y),Math.max(a[2],x),Math.max(a[3],y)],[1e9,1e9,-1e9,-1e9]);
      map.fitBounds([[b[0],b[1]],[b[2],b[3]]],{padding:drawPad(),duration:900})}}
  else show(false);
}

export function init(){
  const saved=store.get('gk.draw',null);if(saved?.pts?.length){D.pts=saved.pts;D.segs=saved.segs||[]}
  map.on('style.load',()=>{if(D.on||D.pts.length){layers();map.getSource('draw').setData(geo());show(D.on)}});
  map.on('click',e=>{
    if(!D.on)return;
    /* auf einen Gipfel getippt: genau dessen Position nehmen */
    const f=map.getLayer('peak-dot')&&map.queryRenderedFeatures([[e.point.x-12,e.point.y-12],[e.point.x+12,e.point.y+12]],{layers:['peak-dot']})[0];
    addPoint(f?f.geometry.coordinates.slice(0,2):[e.lngLat.lng,e.lngLat.lat]);
  });
  for(const id of['#tDraw','#fDraw'])$(id).onclick=()=>toggleDraw();
  $('#dX').onclick=()=>toggleDraw(false);
  $('#dUndo').onclick=undo;$('#dClear').onclick=clear;$('#dGpx').onclick=gpx;
  addEventListener('keydown',e=>{if(e.key==='Escape'&&D.on&&!e.target.closest('input,textarea,select'))toggleDraw(false)});
  addEventListener('gk:view',e=>{if(e.detail!=='map'&&D.on)toggleDraw(false)});
  addEventListener('gk:tool',e=>{if(e.detail!=='draw'&&D.on)toggleDraw(false)});
}
