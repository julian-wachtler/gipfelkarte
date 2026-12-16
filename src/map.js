import maplibregl from 'maplibre-gl';
import GEO from './data/geo.json';
import {$,esc,fmt} from './util.js';
import {AV,BZB,BZWMS,DEM,DIFF,STYLES} from './config.js';
import {MUNI} from './geo.js';
import {S,climbed,tourFor,ui} from './state.js';
import {select} from './card.js';
import {lang,t} from './i18n.js';

/* ---------- Karte ---------- */
const homePad=()=>innerWidth>700?{left:400,top:30,right:30,bottom:30}:{top:80,bottom:140,left:10,right:10};
export const map=new maplibregl.Map({container:'map',style:ui.sat?STYLES.sat:STYLES.topo,bounds:[[BZB[0],BZB[1]],[BZB[2],BZB[3]]],
  fitBoundsOptions:{padding:homePad()},
  pitch:ui.d3?45:0,maxPitch:78,minZoom:1,attributionControl:false,
  pixelRatio:Math.min(devicePixelRatio||1,2),fadeDuration:150,maxTileCacheZoomLevels:6,renderWorldCopies:false});
/* Beim Öffnen (v. a. als App vom Startbildschirm) ist das Fenster manchmal kurz noch winzig: Südtirol passt samt Rand nicht hinein,
   MapLibre lässt die Startansicht dann still weg und die Karte bliebe beim herausgezoomten Globus. Sobald das Fenster groß genug ist,
   nachholen – außer die Karte steht inzwischen schon über Südtirol (z. B. Flug zum Gipfel aus einem Link). */
const outsideHome=()=>{const c=map.getCenter();return c.lng<BZB[0]||c.lng>BZB[2]||c.lat<BZB[1]||c.lat>BZB[3]};
if(outsideHome()){
  const retry=()=>{
    if(!outsideHome())return map.off('resize',retry);
    let cam;try{cam=map.cameraForBounds([[BZB[0],BZB[1]],[BZB[2],BZB[3]]],{padding:homePad()})}catch{}
    if(cam){map.off('resize',retry);map.jumpTo({...cam,pitch:ui.d3?45:0})}
  };
  map.on('resize',retry);
}
/* Gipfelpunkte: Größe nach Höhe, bei Zoom 8 und 13 (auch für Gipfel außerhalb Südtirols in world.js) */
export const DOT_R8=['interpolate',['linear'],['get','ele'],500,1.5,3900,6],DOT_R13=['interpolate',['linear'],['get','ele'],500,4.5,3900,9];
export const LABEL_SIZE=['interpolate',['linear'],['zoom'],8,10.5,13,13.5];
/* zurück zur Startansicht über ganz Südtirol */
export const goHome=()=>map.fitBounds([[BZB[0],BZB[1]],[BZB[2],BZB[3]]],{padding:homePad(),pitch:ui.d3?45:0,bearing:0,duration:1600});
/* Südtirol nicht mehr im Bild: Mitte außerhalb oder deutlich weiter herausgezoomt als die Startansicht */
/* Läuft bei jedem moveend: darf nie werfen. Mit offener Gipfelkarte (großer Kartenrand unten) passt Südtirol nicht mehr ins Bild;
   die Globus-Projektion wirft dann in cameraForBounds statt undefined zu liefern – ein Fehler im moveend blockiert MapLibres Gesten dauerhaft.
   Dann gilt der zuletzt berechnete Startzoom. */
let homeZoom=7;
export const awayFromHome=()=>{const c=map.getCenter();
  try{homeZoom=map.cameraForBounds([[BZB[0],BZB[1]],[BZB[2],BZB[3]]],{padding:homePad()})?.zoom??homeZoom}catch{}
  return map.getZoom()<homeZoom-1||c.lng<BZB[0]||c.lng>BZB[2]||c.lat<BZB[1]||c.lat>BZB[3]};
class HomeControl{
  onAdd(){
    const d=document.createElement('div');d.className='maplibregl-ctrl maplibregl-ctrl-group';
    d.innerHTML=`<button type="button" class="home-ctrl" title="${esc(t('Zurück zu Südtirol'))}" aria-label="${esc(t('Zurück zu Südtirol'))}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11l8-7 8 7"/><path d="M6 9.5V20h12V9.5"/></svg></button>`;
    d.firstChild.onclick=goHome;return d;
  }
  onRemove(){}
}
/* flüssigeres Ziehen & Zoomen: weiches Ausgleiten, sanfteres Mausrad */
export const geo=new maplibregl.GeolocateControl({positionOptions:{enableHighAccuracy:true},trackUserLocation:false,fitBoundsOptions:{maxZoom:13}});
/* Italienisch: italienischer Name, sonst der deutsche/OSM-Name */
/* Quellenangaben eingeklappt starten (ⓘ klappt sie auf); MapLibre zeigt sie sonst anfangs offen über der Karte */
export const collapseAttrib=m=>m.getContainer().querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
export const pname=p=>(lang==='it'&&p.it)||p.name||t('Gipfel ohne Namen');
/* zweiter Name unter dem Titel (der jeweils andere) */
export const altName=p=>lang==='it'?(p.it&&p.name&&p.name!==p.it?p.name:''):(p.it||'');
export function visible(){
  if(S.life)return S.peaks.filter(p=>climbed[p.id]);   // „Meine Gipfel auf dem Globus“: alle bestiegenen, ohne Filter
  const q=$('#q').value.trim().toLowerCase(),ds=new Set(ui.diff);
  return S.peaks.filter(p=>(p.name||ui.unnamed)&&p.ele>=ui.hMin&&p.ele<=ui.hMax
    &&(ui.tal<0||p.t===ui.tal)&&(!ui.only||climbed[p.id])
    &&(!ds.size||(p.d!=null&&ds.has(p.d)))
    &&(!ui.aval||p.a==null||p.a<=ui.aval)
    &&(ui.snow==='any'||(p.s!=null&&(ui.snow==='yes'?p.s>=5:p.s<5)))
    &&(!q||(p.name||'').toLowerCase().includes(q)||p.it.toLowerCase().includes(q)||pname(p).toLowerCase().includes(q)));
}
export const peakGeo=v=>({type:'FeatureCollection',features:(v||visible()).map(p=>({type:'Feature',geometry:{type:'Point',coordinates:[p.lon,p.lat]},
  properties:{id:p.id,name:p.name?pname(p):'',ele:p.ele,c:!!climbed[p.id],pl:!!tourFor(p.id),d:p.d??-1,a:p.a??-1,s:p.s??-1,lbl:p.name?`${p.est?'≈':''}${fmt(p.ele)} m`:''}}))});
export const hutGeo=()=>({type:'FeatureCollection',features:S.huts.map(h=>({type:'Feature',geometry:{type:'Point',coordinates:[h.lon,h.lat]},properties:{name:h.name,ele:h.ele}}))});
export const muniGeo=()=>({type:'FeatureCollection',features:MUNI.map(m=>({type:'Feature',properties:{t:m.t},geometry:{type:'MultiPolygon',coordinates:m.g}}))});
export const maskGeo={type:'Feature',properties:{},geometry:{type:'Polygon',coordinates:[[[0,40],[25,40],[25,52],[0,52],[0,40]],...GEO.border.map(p=>p[0])]}};
export const borderGeo={type:'Feature',properties:{},geometry:{type:'MultiPolygon',coordinates:GEO.border}};

export function colorExpr(){
  const m=(prop,obj,fb)=>['match',['get',prop],...Object.entries(obj).flatMap(([k,v])=>[+k,v]),fb];
  if(ui.color==='d')return m('d',Object.fromEntries(Object.entries(DIFF).map(([k,v])=>[k,v[2]])),'#ffffff');
  if(ui.color==='a')return m('a',Object.fromEntries(Object.entries(AV).map(([k,v])=>[k,v[1]])),'#ffffff');
  if(ui.color==='s')return['case',['<',['get','s'],0],'#ffffff',['<',['get','s'],5],'#c9b28f',['interpolate',['linear'],['get','s'],5,'#cfe3ff',60,'#6fa3e8',200,'#1d4fa8']];
  return['case',['get','c'],'#d42a20',['get','pl'],'#2b62c9','#ffffff'];
}
export function legend(){
  const it=(c,t)=>`<span><i style="background:${c}"></i>${esc(t)}</span>`;
  $('#leg').innerHTML=ui.color==='d'?Object.values(DIFF).map(v=>it(v[2],t(v[0]))).join('')
   :ui.color==='a'?Object.values(AV).map(v=>it(v[1],t(v[0]))).join('')+it('#fff',t('keine Angabe'))
   :ui.color==='s'?it('#c9b28f',t('schneefrei'))+it('#cfe3ff',t('wenig'))+it('#6fa3e8','~60 cm')+it('#1d4fa8','200 cm+')
   :it('#d42a20',t('bestiegen'))+it('#2b62c9',t('geplant'))+it('#fff',t('offen'));
  $('#mleg').innerHTML=ui.color==='h'?'':$('#leg').innerHTML;
}
export function paint(){
  if(!map.getLayer('peak-dot'))return;
  map.setPaintProperty('peak-dot','circle-color',colorExpr());
  map.setPaintProperty('peak-dot','circle-stroke-color',['case',['get','c'],ui.color==='h'?'#ffffff':'#d42a20','#1d2a24']);
  map.setPaintProperty('peak-dot','circle-stroke-width',['case',['get','c'],ui.color==='h'?1.6:3,1.4]);
  legend();
}
export function talLayer(){
  if(!map.getLayer('tal-fill'))return;
  const f=['==',['get','t'],ui.tal];
  map.setFilter('tal-fill',f);map.setFilter('tal-line',f);
}
export function applyTerrain(ease){
  if(!map.getSource('dem'))return;
  map.setTerrain(ui.d3?{source:'dem',exaggeration:1.1}:null);
  if(ease)map.easeTo({pitch:ui.d3?60:0,duration:900});
}

export function init(){
map.dragPan.enable({linearity:0.25,easing:t=>1-Math.pow(1-t,3),deceleration:2200,maxSpeed:1600});
map.scrollZoom.setWheelZoomRate(1/320);map.scrollZoom.setZoomRate(1/90);
map.touchZoomRotate.enable();map.touchPitch.enable();map.doubleClickZoom.enable();
map.addControl(new maplibregl.AttributionControl({compact:true}),'bottom-right');
map.once('load',()=>collapseAttrib(map));
map.addControl(new maplibregl.NavigationControl({visualizePitch:true}),'top-right');
map.addControl(new maplibregl.ScaleControl({unit:'metric'}),'bottom-left');
map.addControl(geo,'top-right');
map.addControl(new HomeControl(),'top-right');

map.on('style.load',()=>{
  map.setProjection({type:'globe'});   // weit herausgezoomt eine Kugel, beim Hineinzoomen fließend flach
  if(!map.getSource('dem'))map.addSource('dem',DEM());
  if(!map.getSource('hs'))map.addSource('hs',DEM());
  const firstSym=(map.getStyle().layers.find(l=>l.type==='symbol')||{}).id;
  try{map.addLayer({id:'hillshade',type:'hillshade',source:'hs',maxzoom:12.5,paint:{'hillshade-method':'multidirectional',
    'hillshade-illumination-direction':[270,315,0,45],'hillshade-illumination-altitude':[30,30,30,30],
    'hillshade-highlight-color':['#ffffff','#ffffff','#ffffff','#ffffff'],'hillshade-shadow-color':['#3d3a33','#2a2925','#3d3a33','#4a463d'],
    'hillshade-exaggeration':ui.sat?0.15:0.45}},firstSym)}catch{}
  if(!map.getLayer('hillshade'))map.addLayer({id:'hillshade',type:'hillshade',source:'hs',maxzoom:12.5,paint:{'hillshade-exaggeration':ui.sat?0.2:0.5,'hillshade-shadow-color':'#2a2925','hillshade-highlight-color':'#ffffff'}},firstSym);
  if(!ui.sat){
    if(!map.getSource('bzr'))map.addSource('bzr',{type:'raster',tileSize:512,minzoom:11,maxzoom:19,bounds:BZB,attribution:'Relief 0,5 m © Land Südtirol (CC0)',
      tiles:[BZWMS('p_bz-Elevation','DigitalTerrainModel-0.5m-Hillshade','image/jpeg')]});
    map.addLayer({id:'bzr',type:'raster',source:'bzr',minzoom:11.5,paint:{'raster-opacity':['interpolate',['linear'],['zoom'],11.5,0,12.5,0.32],'raster-contrast':0.15,'raster-fade-duration':200}},firstSym);
  }
  map.addSource('mask',{type:'geojson',data:maskGeo});
  map.addSource('border',{type:'geojson',data:borderGeo});
  map.addSource('munis',{type:'geojson',data:muniGeo()});
  /* weit draußen (Globus) wäre die Abdunklung nur ein dunkles Rechteck über Europa: dort ausblenden */
  map.addLayer({id:'mask',type:'fill',source:'mask',paint:{'fill-color':'#16201b','fill-opacity':['interpolate',['linear'],['zoom'],4.5,0,6.5,ui.sat?0.45:0.32]}},firstSym);
  map.addLayer({id:'tal-fill',type:'fill',source:'munis',filter:['==',['get','t'],ui.tal],paint:{'fill-color':'#d42a20','fill-opacity':0.08}},firstSym);
  map.addLayer({id:'tal-line',type:'line',source:'munis',filter:['==',['get','t'],ui.tal],paint:{'line-color':'#d42a20','line-width':1.2,'line-dasharray':[2,2]}},firstSym);
  map.addLayer({id:'border-case',type:'line',source:'border',paint:{'line-color':'#ffffff','line-width':5,'line-opacity':0.85}});
  map.addLayer({id:'border',type:'line',source:'border',paint:{'line-color':'#d42a20','line-width':2.2}});
  applyTerrain(false);
  try{map.setSky({'sky-color':'#8fbbe0','horizon-color':'#e9f1f4','fog-color':'#e9f1f4','sky-horizon-blend':0.55,'horizon-fog-blend':0.6,'fog-ground-blend':0.25,'atmosphere-blend':['interpolate',['linear'],['zoom'],0,1,10,1,12,0]})}catch{}
  map.addSource('routes',{type:'geojson',data:S.routesGeo});
  map.addLayer({id:'route-case',type:'line',source:'routes',filter:['==',['geometry-type'],'LineString'],layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':'#ffffff','line-width':['case',['get','on'],9,6],'line-opacity':0.9}});
  map.addLayer({id:'route-line',type:'line',source:'routes',filter:['==',['geometry-type'],'LineString'],layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':['get','col'],'line-width':['case',['get','on'],5.5,3.5],'line-opacity':['case',['get','on'],1,0.7]}});
  map.addLayer({id:'route-start',type:'circle',source:'routes',filter:['==',['geometry-type'],'Point'],paint:{'circle-radius':7,'circle-color':['get','col'],'circle-stroke-color':'#fff','circle-stroke-width':2}});
  map.addLayer({id:'route-label',type:'symbol',source:'routes',filter:['==',['geometry-type'],'Point'],layout:{'text-field':['get','lbl'],'text-font':['Noto Sans Bold'],'text-size':13,'text-offset':[0,1.2],'text-anchor':'top','text-allow-overlap':true},
    paint:{'text-color':['get','col'],'text-halo-color':'#fff','text-halo-width':2}});
  map.addSource('peaks',{type:'geojson',data:peakGeo(),attribution:'Gipfel, Hütten & Wege © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap-Mitwirkende</a>'});
  map.addSource('huts',{type:'geojson',data:hutGeo()});
  const hv=ui.huts?'visible':'none';
  map.addLayer({id:'hut-dot',type:'circle',source:'huts',minzoom:10,layout:{visibility:hv},paint:{'circle-radius':4.5,'circle-color':'#8a5a2b','circle-stroke-color':'#fff','circle-stroke-width':1.5}});
  map.addLayer({id:'hut-label',type:'symbol',source:'huts',minzoom:12.5,layout:{visibility:hv,'text-field':['get','name'],'text-font':['Noto Sans Regular'],'text-size':11,'text-offset':[0,0.8],'text-anchor':'top','text-optional':true},
    paint:{'text-color':'#5b3a19','text-halo-color':'rgba(255,255,255,.9)','text-halo-width':1.4}});
  map.addLayer({id:'peak-sel',type:'circle',source:'peaks',filter:['==',['get','id'],S.sel?S.sel.id:''],paint:{'circle-radius':16,'circle-color':'rgba(212,42,32,.15)','circle-stroke-color':'#d42a20','circle-stroke-width':2.5}});
  map.addLayer({id:'peak-dot',type:'circle',source:'peaks',paint:{
    'circle-radius':['interpolate',['linear'],['zoom'],8,DOT_R8,13,DOT_R13],
    'circle-color':'#fff','circle-stroke-color':'#1d2a24','circle-stroke-width':1.5}});
  map.addLayer({id:'peak-label',type:'symbol',source:'peaks',filter:['!=',['get','name'],''],layout:{
    'text-field':['format',['get','name'],{},'\n',{},['get','lbl'],{'font-scale':0.8}],
    'text-font':['Noto Sans Bold'],'text-size':LABEL_SIZE,'text-offset':[0,0.9],'text-anchor':'top','text-max-width':9,'symbol-sort-key':['-',0,['get','ele']]},
    paint:{'text-color':ui.sat?'#ffffff':'#1d2a24','text-halo-color':ui.sat?'rgba(0,0,0,.75)':'rgba(255,255,255,.92)','text-halo-width':1.6}});
  paint();
});
map.on('click','peak-dot',e=>{if(!S.drawing&&!S.sun&&!S.radar&&!S.orbit)select(e.features[0].properties.id,true)});
map.on('click','hut-dot',e=>{if(S.drawing||S.sun||S.radar||S.orbit)return;const p=e.features[0].properties;new maplibregl.Popup({offset:8}).setLngLat(e.lngLat).setHTML(`<b>${esc(p.name)}</b>${p.ele?`<br>${fmt(p.ele)} m`:''}`).addTo(map)});
for(const l of['peak-dot','hut-dot']){map.on('mouseenter',l,()=>map.getCanvas().style.cursor='pointer');map.on('mouseleave',l,()=>map.getCanvas().style.cursor='')}


}
