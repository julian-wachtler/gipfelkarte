import {sleep,store} from '../util.js';
import {S,src} from '../state.js';
import {t} from '../i18n.js';

/* ---------- Schneehöhe (Open-Meteo, Modell) ---------- */
export async function loadSnow(){
  src('Snow',t('Schnee: lädt …'));
  const C=0.05,cells=new Map();
  for(const p of S.peaks){const k=`${Math.round(p.lat/C)*C}|${Math.round(p.lon/C)*C}`;const c=cells.get(k);if(!c||c.ele<p.ele)cells.set(k,{ele:p.ele})}
  const cache=store.get('gk.snow',null),fresh=cache&&Date.now()-cache.t<3*36e5?cache.v:{};
  const todo=[...cells.keys()].filter(k=>fresh[k]==null);
  for(let i=0;i<todo.length;i+=100){
    const part=todo.slice(i,i+100),ll=part.map(k=>k.split('|').map(Number));
    const u=`https://api.open-meteo.com/v1/forecast?latitude=${ll.map(x=>x[0].toFixed(3)).join(',')}&longitude=${ll.map(x=>x[1].toFixed(3)).join(',')}&elevation=${part.map(k=>cells.get(k).ele).join(',')}&current=snow_depth&timezone=Europe%2FRome`;
    const r=await fetch(u);if(!r.ok)throw new Error('HTTP '+r.status);
    let j=await r.json();if(!Array.isArray(j))j=[j];
    j.forEach((o,k)=>{fresh[part[k]]=Math.round((o.current?.snow_depth??0)*100)});
    await sleep(300);
  }
  store.set('gk.snow',{t:cache&&todo.length===0?cache.t:Date.now(),v:fresh});
  for(const p of S.peaks){const k=`${Math.round(p.lat/C)*C}|${Math.round(p.lon/C)*C}`;p.s=fresh[k]??null}
  src('Snow',t('Schnee: Open-Meteo-Modell ✓'));
}
