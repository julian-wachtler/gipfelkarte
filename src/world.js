import maplibregl from 'maplibre-gl';
import {esc,fmt} from './util.js';
import {S,climbed,ui} from './state.js';
import {DOT_R13,DOT_R8,LABEL_SIZE,map} from './map.js';
import {getPhoto,photoUrl} from './photos.js';
import {LOC,t} from './i18n.js';

/* ---------- Gipfel außerhalb Südtirols ----------
   Gipfelbuch-Einträge mit eigenen Koordinaten ({name, ele, lat, lon, land}), z. B. Peru oder Marokko.
   Sie haben keinen OSM-Gipfel in den Südtirol-Daten und werden als eigene Ebene gezeichnet. */
export const isWorld=id=>{const c=climbed[id];return!!c&&c.lat!=null&&c.lon!=null&&!S.peaks.some(p=>p.id===id)};
export const worldGeo=()=>({type:'FeatureCollection',features:Object.entries(climbed).filter(([id])=>isWorld(id)).map(([id,c])=>({type:'Feature',
  geometry:{type:'Point',coordinates:[c.lon,c.lat]},properties:{id,name:c.name||'',ele:c.ele||0,lbl:c.ele?`${fmt(c.ele)} m`:''}}))});
export const updateWorld=()=>map.getSource('wpeaks')?.setData(worldGeo());

const deDate=s=>{const[y,m,d]=String(s||'').split('-').map(Number);return y&&m&&d?new Date(y,m-1,d).toLocaleDateString(LOC):''};
let pop=null;
export async function showWorld(id,fly){
  const c=climbed[id];if(!c||c.lat==null)return;
  const {setView}=await import('./tours.js');
  if(S.view!=='map'){setView('map');await new Promise(r=>setTimeout(r,120))}   // Ansichtswechsel setzt den Kartenrand neu und würde den Flug sonst abbrechen
  if(fly)map.flyTo({center:[c.lon,c.lat],zoom:12.5,pitch:ui.d3?60:0,duration:3200,essential:true});
  const url=photoUrl(id,await getPhoto(id));
  pop?.remove();
  pop=new maplibregl.Popup({offset:10,maxWidth:'280px',className:'wpop'}).setLngLat([c.lon,c.lat]).setHTML(
    `${url?`<img src="${url}" alt="">`:''}<b>${esc(c.name||t('Gipfel'))}</b><br>${c.ele?fmt(c.ele)+' m':''}${c.land?' · '+esc(t(c.land)):''}`
    +`${c.date?`<br><small>${t('bestiegen')} ${esc(deDate(c.date))}</small>`:''}${c.note?`<br><small>${esc(c.note)}</small>`:''}`).addTo(map);
}

export function init(){
  const st=document.createElement('style');
  st.textContent='.wpop .maplibregl-popup-content{padding:0 0 10px;overflow:hidden}.wpop img{display:block;width:100%;max-height:200px;object-fit:cover;margin-bottom:8px}.wpop b,.wpop small{margin:0 12px}.wpop b{display:inline-block;font-size:16px}';
  document.head.appendChild(st);
  map.on('style.load',()=>{
    map.addSource('wpeaks',{type:'geojson',data:worldGeo()});
    map.addLayer({id:'wpeak-dot',type:'circle',source:'wpeaks',paint:{'circle-radius':['interpolate',['linear'],['zoom'],2,4,6,4.5,8,DOT_R8,13,DOT_R13],   // auf dem Globus gut sichtbar, ab Südtirol-Zoom wie die Südtiroler Gipfel
      'circle-color':'#d42a20','circle-stroke-color':'#fff','circle-stroke-width':1.6}});
    map.addLayer({id:'wpeak-label',type:'symbol',source:'wpeaks',layout:{'text-field':['format',['get','name'],{},'\n',{},['get','lbl'],{'font-scale':0.8}],
      'text-font':['Noto Sans Bold'],'text-size':LABEL_SIZE,'text-offset':[0,0.9],'text-anchor':'top','text-max-width':9},
      paint:{'text-color':ui.sat?'#fff':'#1d2a24','text-halo-color':ui.sat?'rgba(0,0,0,.75)':'rgba(255,255,255,.92)','text-halo-width':1.6}});
  });
  map.on('click','wpeak-dot',e=>{if(!S.drawing)showWorld(e.features[0].properties.id,false)});
  map.on('mouseenter','wpeak-dot',()=>map.getCanvas().style.cursor='pointer');
  map.on('mouseleave','wpeak-dot',()=>map.getCanvas().style.cursor='');
}
