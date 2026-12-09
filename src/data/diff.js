import {store} from '../util.js';
import {BB} from '../config.js';
import {distM} from '../geo.js';
import {S,src} from '../state.js';
import {t} from '../i18n.js';
import {overpass} from './peaks.js';

/* ---------- Schwierigkeit aus Wegen am Gipfel ---------- */
export const SAC={hiking:1,mountain_hiking:2,demanding_mountain_hiking:3,alpine_hiking:4,demanding_alpine_hiking:5,difficult_alpine_hiking:6};
export const easy=r=>r===7?4.5:r===8?9:r;
export async function loadDiff(force){
  if(S.peakSrc==='static'&&S.peaks.some(p=>p.d!=null)){for(const p of S.peaks)p.d??=0;src('Diff',t('Schwierigkeit: aus OSM-Wegen (vorberechnet) ✓'));return}
  const c=store.get('gk.diff2',null);
  if(!force&&c&&Date.now()-c.t<14*864e5){for(const p of S.peaks)p.d=c.m[p.id]??0;src('Diff',t('Schwierigkeit: aus OSM-Wegen ✓'));return}
  const el=await overpass(`[out:json][timeout:170];node["natural"="peak"](${BB})->.p;way(around.p:100)["highway"~"^(path|footway|track|via_ferrata|steps|bridleway)$"]->.w;.w out body;node(w.w)(around.p:100);out skel;`,'Diff',190000);
  const near=new Map(),grid=new Map(),G=0.003,key=(x,y)=>`${Math.floor(x/G)},${Math.floor(y/G)}`;
  for(const p of S.peaks)(grid.get(key(p.lon,p.lat))||grid.set(key(p.lon,p.lat),[]).get(key(p.lon,p.lat))).push(p);
  for(const e of el)if(e.type==='node')near.set(e.id,e);
  const best={};
  for(const w of el){if(w.type!=='way')continue;
    const t=w.tags||{},r=(t.highway==='via_ferrata'||t.via_ferrata_scale)?7:SAC[t.sac_scale]??(['track','footway','steps','bridleway'].includes(t.highway)?1:8);
    for(const nid of w.nodes||[]){const nd=near.get(nid);if(!nd)continue;
      const gx=Math.floor(nd.lon/G),gy=Math.floor(nd.lat/G);
      for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(const p of grid.get(`${gx+a},${gy+b}`)||[])
        if(distM(p.lon,p.lat,nd.lon,nd.lat)<=100&&(best[p.id]==null||easy(r)<easy(best[p.id])))best[p.id]=r}}
  for(const p of S.peaks)p.d=best[p.id]??0;
  store.set('gk.diff2',{t:Date.now(),m:Object.fromEntries(S.peaks.map(p=>[p.id,p.d]))});
  src('Diff',t('Schwierigkeit: aus OSM-Wegen ✓'));
}
