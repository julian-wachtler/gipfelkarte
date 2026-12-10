import {$} from './util.js';
import {S,climbed} from './state.js';
import {goHome,map} from './map.js';
import {refresh} from './list.js';
import {fitPad} from './mobile.js';
import {setView} from './tours.js';
import {isWorld} from './world.js';
import {t} from './i18n.js';

/* ---------- Meine Gipfel auf dem Globus ----------
   Zeigt alle bestiegenen Gipfel, in Südtirol und weltweit, ohne die Kartenfilter, und zoomt so weit
   hinaus, dass alle zu sehen sind. Endet mit ✕ oder beim Wechsel in eine andere Ansicht. */
const points=()=>[...S.peaks.filter(p=>climbed[p.id]).map(p=>[p.lon,p.lat]),
  ...Object.entries(climbed).filter(([id])=>isWorld(id)).map(([,c])=>[c.lon,c.lat])];
/* Rechteck um alle Punkte: [[W,S],[O,N]] */
export const boundsOf=pts=>[[Math.min(...pts.map(p=>p[0])),Math.min(...pts.map(p=>p[1]))],[Math.max(...pts.map(p=>p[0])),Math.max(...pts.map(p=>p[1]))]];

export async function showLife(){
  const pts=points();if(!pts.length)return;
  S.life=true;document.body.classList.add('life');
  $('#lifeN').textContent=t('{n} Gipfel',{n:pts.length});
  if(S.view!=='map'){setView('map');await new Promise(r=>setTimeout(r,120))}   // Ansichtswechsel setzt den Kartenrand neu und würde den Flug sonst abbrechen
  refresh();
  map.fitBounds(boundsOf(pts),{padding:fitPad(),maxZoom:10,pitch:0,bearing:0,duration:2500});
}
export function endLife(fly){
  if(!S.life)return;
  S.life=false;document.body.classList.remove('life');refresh();
  if(fly)goHome();
}
$('#lifeX').onclick=()=>endLife(true);
addEventListener('gk:view',e=>{if(e.detail!=='map')endLife(false)});
