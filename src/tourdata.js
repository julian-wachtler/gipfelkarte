/* ---------- Touren: Datenmodell ohne DOM (testbar) ----------
   Tour = {id, pid, name, ele, lat, lon, date:'' | 'JJJJ-MM-TT', note, route:null | {…}, created}
   Ohne Datum = Wunschliste. */
import {daysUntil} from './weather.js';

export function makeTour(p,now=Date.now()){
  return{id:'t'+now.toString(36)+Math.random().toString(36).slice(2,6),pid:p.id,name:p.name||'',ele:p.ele,lat:p.lat,lon:p.lon,date:'',note:'',route:null,created:now};
}
/* Abschnitte: Demnächst (aufsteigend), Wunschliste (zuletzt hinzugefügt oben), Vergangen (neueste oben) */
export function sections(tours,now=new Date()){
  const up=[],wish=[],past=[];
  for(const t of tours){if(!t.date)wish.push(t);else if(daysUntil(t.date,now)<0)past.push(t);else up.push(t)}
  up.sort((a,b)=>a.date.localeCompare(b.date));past.sort((a,b)=>b.date.localeCompare(a.date));wish.sort((a,b)=>b.created-a.created);
  return{up,wish,past};
}
/* Route für die Ablage verkleinern: 5 Nachkommastellen (~1 m), Höhen ganzzahlig */
export function compactRoute(r){
  const k=x=>Math.round(x*1e5)/1e5;
  return{letter:r.letter,col:r.col,from:r.from,t:r.t,up:Math.round(r.up),dn:Math.round(r.dn),km:r.km,diff:r.diff,refs:r.refs||[],startEle:r.startEle,
    coords:r.coords.map(([x,y])=>[k(x),k(y)]),prof:r.prof.map(([d,e])=>[Math.round(d),Math.round(e)])};
}
/* gleiche Route? (für „gespeichert“-Anzeige) */
export const sameRoute=(a,b)=>!!a&&!!b&&a.from===b.from&&a.coords.length===b.coords.length&&Math.abs(a.t-b.t)<1e-6;
