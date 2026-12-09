import maplibregl from 'maplibre-gl';
import {$,fmt} from './util.js';
import {S} from './state.js';
import {DEM,STYLES} from './config.js';
import {distM} from './geo.js';
import {collapseAttrib,map,pname} from './map.js';
import {select} from './card.js';
import {demLoad,eleAt} from './dem.js';
import {visiblePeaks} from './panocalc.js';
import {dec,lang,t} from './i18n.js';

/* ---------- Gipfelpanorama: echte 3D-Sicht (Satellitenbild auf Gelände), Kamera steht am Gipfel ---------- */
const PEAK_R=15e3,VALLEY_R=30e3,PLACE_R=15e3;          // Beschriftungs-Umkreis: Gipfel, Täler und Städte, Dörfer
const DIRS=t('N,NO,O,SO,S,SW,W,NW').split(',');
const FOV=[15,75],PITCH=[60,100];                        // Zoom (Bildwinkel) und Blick nach unten/oben
const pano={p:null,map:null,run:0,cam:null,bearing:0,pitch:88};

const msg=m=>{$('#panoMsg').textContent=m||'';$('#panoMsg').style.display=m?'block':'none'};
const clamp=(v,[a,b])=>Math.max(a,Math.min(b,v));
function box(p,r){const dl=r/111000,dn=dl/Math.cos(p.lat*Math.PI/180);return[p.lon-dn,p.lat-dl,p.lon+dn,p.lat+dl]}

/* Orte und Täler (vorab aus OSM, public/data/places.json) */
let placesP=null;
const places=()=>placesP??=fetch(import.meta.env.BASE_URL+'data/places.json').then(r=>r.ok?r.json():{places:[]}).then(j=>j.places||[]).catch(()=>{placesP=null;return[]});
const plName=q=>(lang==='it'&&q.it)||q.name;

/* MapLibre vergrößert Beschriftungen nahe der Kamera: Faktor min(4; 0,5 + 0,5·CAM_D/Entfernung).
   Die Schriftgröße wird durch denselben Faktor geteilt, damit alle Namen gleich groß erscheinen. */
const CAM_D=7000;                                        // Kamera → Kartenmittelpunkt (m); Beschriftungen bis 5·CAM_D
const size=px=>['/',px,['min',4,['+',0.5,['/',CAM_D/2,['max',1,['get','d']]]]]];
function style(){
  const sat=structuredClone(STYLES.sat);
  return{version:8,glyphs:sat.glyphs,
    sources:{...sat.sources,dem:DEM(),
      peaks:{type:'geojson',data:{type:'FeatureCollection',features:[]}},
      places:{type:'geojson',data:{type:'FeatureCollection',features:[]}}},
    terrain:{source:'dem',exaggeration:1},
    sky:{'sky-color':'#6f9fd6','horizon-color':'#dce6ef','fog-color':'#cfdae4','sky-horizon-blend':0.7,'horizon-fog-blend':0.7,'fog-ground-blend':0.92,'atmosphere-blend':0},
    layers:[...sat.layers,
      {id:'pl-valley',type:'symbol',source:'places',filter:['==',['get','k'],'valley'],
        layout:{'text-field':['get','name'],'text-font':['Noto Sans Italic'],'text-size':size(15),'text-transform':'uppercase','text-letter-spacing':0.12,
          'text-max-width':12,'symbol-sort-key':['get','d']},
        paint:{'text-color':'#d9ecff','text-halo-color':'rgba(10,30,50,.85)','text-halo-width':1.6}},
      {id:'pl-place',type:'symbol',source:'places',filter:['!=',['get','k'],'valley'],
        layout:{'text-field':['get','name'],'text-font':['Noto Sans Regular'],'text-size':size(12),'text-max-width':10,'symbol-sort-key':['get','d']},
        paint:{'text-color':'#fff5d6','text-halo-color':'rgba(0,0,0,.75)','text-halo-width':1.4}},
      {id:'pk-dot',type:'circle',source:'peaks',paint:{'circle-radius':4,'circle-color':'#d42a20','circle-stroke-color':'#fff','circle-stroke-width':1.5,
        'circle-pitch-alignment':'viewport','circle-pitch-scale':'viewport'}},
      {id:'pk',type:'symbol',source:'peaks',
        layout:{'text-field':['format',['get','name'],{},'\n',{},['get','sub'],{'font-scale':0.8}],
          'text-font':['Noto Sans Bold'],'text-size':size(14),'text-anchor':'bottom','text-offset':[0,-0.5],'text-max-width':12,'symbol-sort-key':['get','d']},
        paint:{'text-color':'#ffffff','text-halo-color':'rgba(0,0,0,.7)','text-halo-width':1.6}}]};
}

/* Kamera fest am Gipfel, nur Blickrichtung, Neigung und Bildwinkel ändern sich.
   MapLibre stellt die Kamera hinter den Kartenmittelpunkt; der Mittelpunkt liegt hier CAM_D in
   Blickrichtung, der Zoom ergibt sich aus Bildwinkel und Fensterhöhe. (Eigene Rechnung, weil
   calculateCameraOptionsFromCameraLngLatAltRotation bei flachem Blick am Gelände scheitert.) */
function aim(){
  const m=pano.map;if(!m||!pano.cam)return;
  const[lon,lat]=pano.cam.ll,R=Math.PI/180,fov=m.getVerticalFieldOfView()*R;
  const mpp=CAM_D/(0.5*m.getContainer().clientHeight/Math.tan(fov/2));      // Meter pro Pixel am Mittelpunkt
  const zoom=Math.log2(40075016.686*Math.cos(lat*R)/(512*mpp));
  const h=CAM_D*Math.sin(pano.pitch*R),br=pano.bearing*R;
  m.jumpTo({center:[lon+h*Math.sin(br)/(111320*Math.cos(lat*R)),lat+h*Math.cos(br)/110540],elevation:pano.cam.alt-CAM_D*Math.cos(pano.pitch*R),
    zoom,pitch:pano.pitch,bearing:pano.bearing});
  const b=(pano.bearing%360+360)%360;
  $('#panoEx').textContent=t('Blick nach {d} ({a}°)',{d:DIRS[Math.round(b/45)%8],a:Math.round(b)});
}

export async function openPano(p){
  const run=++pano.run;pano.p=p;closeMap();
  $('#pano').hidden=false;document.body.classList.add('panoopen');
  $('#panoT').textContent=t('Panorama vom {name}',{name:pname(p)});
  $('#panoS').textContent=t('{m} m · Gipfel bis {km} km',{m:fmt(p.ele),km:PEAK_R/1000});
  msg(t('Lade Gelände …'));
  pano.bearing=map.getBearing();pano.pitch=88;pano.cam={ll:[p.lon,p.lat],alt:p.ele+25};
  const m=pano.map=new maplibregl.Map({container:'panoMap',style:style(),attributionControl:false,centerClampedToGround:false,
    center:[p.lon,p.lat],zoom:13,pitch:80,maxPitch:PITCH[1],
    dragPan:false,dragRotate:false,scrollZoom:false,boxZoom:false,doubleClickZoom:false,touchZoomRotate:false,touchPitch:false,keyboard:false,
    pixelRatio:Math.min(devicePixelRatio||1,2),fadeDuration:150,renderWorldCopies:false});
  m.addControl(new maplibregl.AttributionControl({compact:true}),'bottom-right');
  const ready=new Promise(r=>m.once('load',r));
  ready.then(()=>{if(run!==pano.run)return;
    m.setVerticalFieldOfView(50);aim();collapseAttrib(m);
    /* Gelände am Standort kann höher sein als die OSM-Höhe: Kamera knapp darüber halten */
    m.once('idle',()=>{if(run!==pano.run)return;const g=m.queryTerrainElevation([p.lon,p.lat]);if(g!=null&&g+20>pano.cam.alt){pano.cam.alt=g+20;aim()}});
  });
  m.on('click','pk',e=>{const id=e.features[0]?.properties.id;if(id){closePano();select(id,true)}});
  m.on('mouseenter','pk',()=>{m.getCanvas().style.cursor='pointer'});m.on('mouseleave','pk',()=>{m.getCanvas().style.cursor=''});

  /* Beschriftungen: nur was vom Gipfel aus sichtbar ist (Geländemodell), im jeweiligen Umkreis */
  await demLoad(...box(p,VALLEY_R),11,(a,b)=>{if(run===pano.run)msg(t('Lade Gelände {a}/{b} …',{a,b}))});
  if(run!==pano.run)return;
  msg(t('Berechne Sichtlinien …'));await new Promise(r=>setTimeout(r,30));
  const o={lon:p.lon,lat:p.lat,h:p.ele+2},z=(lon,lat)=>eleAt(lon,lat,11);
  const peaks=visiblePeaks(o,S.peaks.filter(q=>q.name&&q.id!==p.id),z,{maxD:PEAK_R});
  /* Täler und Orte gelten als sichtbar, wenn die Luft 150 m über dem Talboden bzw. 40 m über dem Ort zu sehen ist */
  const near=(await places()).filter(q=>distM(p.lon,p.lat,q.lon,q.lat)<(q.k==='village'?PLACE_R:VALLEY_R));
  const plVis=visiblePeaks(o,near.map(q=>({...q,ele:(z(q.lon,q.lat)??0)+(q.k==='valley'?150:40)})),z,{maxD:VALLEY_R,minD:300,tol:0.4});
  await ready;if(run!==pano.run||!pano.map)return;
  const pt=(c,props)=>({type:'Feature',geometry:{type:'Point',coordinates:c},properties:props});
  m.getSource('peaks').setData({type:'FeatureCollection',features:peaks.map(v=>pt([v.p.lon,v.p.lat],
    {id:v.p.id,name:pname(v.p),sub:`${fmt(v.p.ele)} m · ${dec(v.d/1000)} km`,d:Math.round(v.d)}))});
  m.getSource('places').setData({type:'FeatureCollection',features:plVis.map(v=>pt([v.p.lon,v.p.lat],{k:v.p.k,name:plName(v.p),d:Math.round(v.d)}))});
  msg(peaks.length?'':t('Keine Gipfel aus der Datenbank sichtbar.'));
}
function closeMap(){if(pano.map){pano.map.remove();pano.map=null}}
export function closePano(){pano.run++;closeMap();$('#pano').hidden=true;document.body.classList.remove('panoopen');msg('')}

export function init(){
  $('#panoX').onclick=closePano;
  const el=$('#panoMap');
  addEventListener('keydown',e=>{if($('#pano').hidden)return;
    if(e.key==='Escape'){closePano();return}
    if(!/^Arrow(Left|Right|Up|Down)$/.test(e.key))return;e.preventDefault();
    if(e.key==='ArrowLeft')pano.bearing-=10;if(e.key==='ArrowRight')pano.bearing+=10;
    if(e.key==='ArrowUp')pano.pitch=clamp(pano.pitch+3,PITCH);if(e.key==='ArrowDown')pano.pitch=clamp(pano.pitch-3,PITCH);aim()});
  /* Ziehen dreht und neigt den Blick (Bild folgt dem Finger), zwei Finger oder Mausrad zoomen */
  const pts=new Map();let pinch=null;
  const degPx=()=>(pano.map?.getVerticalFieldOfView()??50)/Math.max(1,el.clientHeight);
  el.addEventListener('pointerdown',e=>{pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pts.size===2){const[a,b]=[...pts.values()];pinch={d:Math.hypot(a.x-b.x,a.y-b.y),f:pano.map?.getVerticalFieldOfView()??50}}});
  el.addEventListener('pointermove',e=>{const q=pts.get(e.pointerId);if(!q||!pano.map)return;
    if(pts.size===2&&pinch){q.x=e.clientX;q.y=e.clientY;const[a,b]=[...pts.values()];
      pano.map.setVerticalFieldOfView(clamp(pinch.f*pinch.d/Math.max(20,Math.hypot(a.x-b.x,a.y-b.y)),FOV));aim();return}
    const k=degPx();pano.bearing-=(e.clientX-q.x)*k;pano.pitch=clamp(pano.pitch+(e.clientY-q.y)*k,PITCH);
    q.x=e.clientX;q.y=e.clientY;aim()});
  const up=e=>{pts.delete(e.pointerId);if(pts.size<2)pinch=null};
  el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);el.addEventListener('pointerleave',up);
  el.addEventListener('wheel',e=>{if(!pano.map)return;e.preventDefault();
    pano.map.setVerticalFieldOfView(clamp(pano.map.getVerticalFieldOfView()*Math.exp(e.deltaY*0.0015),FOV));aim()},{passive:false});
}
