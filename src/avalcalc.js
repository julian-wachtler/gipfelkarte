import {AVV} from './config.js';

/* ---------- Lawinenlage nach Höhe und Hangrichtung (Euregio-Bericht, CAAMLv6) ----------
   Ein Hang ist eine Gefahrenstelle, wenn er steil genug ist und Hangrichtung und Höhe zu einem
   gemeldeten Lawinenproblem seiner Region passen. */
export const ASPECTS=['N','NE','E','SE','S','SW','W','NW'];        // Reihenfolge im Bericht (englisch)
export const MIN_SLOPE=30;                                           // ab hier lösen sich Schneebrettlawinen
export const PROBLEMS={wind_slab:'Triebschnee',new_snow:'Neuschnee',persistent_weak_layers:'Altschnee',
  wet_snow:'Nassschnee',gliding_snow:'Gleitschnee',cornices:'Wechten',
  no_distinct_avalanche_problem:'Kein ausgeprägtes Lawinenproblem',favourable_situation:'Günstige Situation'};
const NONE=new Set(['no_distinct_avalanche_problem','favourable_situation']);

export const bound=v=>v==='treeline'?2000:+v;
export const inBand=(ele,el)=>(el?.lowerBound==null||ele>=bound(el.lowerBound))&&(el?.upperBound==null||ele<bound(el.upperBound));

/* Gefahrenstufe in dieser Höhe (höchste passende Einstufung), null ohne Angabe */
export function dangerAt(ratings,ele){
  let mx=null;
  for(const d of ratings||[]){const v=AVV[d.mainValue];if(v==null||!inBand(ele,d.elevation))continue;mx=mx==null?v:Math.max(mx,v)}
  return mx;
}

/* Hangrichtung (Index in ASPECTS) und Neigung in Grad aus dem Höhengefälle:
   dzdx = Anstieg nach Osten, dzdy = Anstieg nach Norden (je m/m). Der Hang schaut bergab. */
export const aspectIdx=(dzdx,dzdy)=>{const b=Math.atan2(-dzdx,-dzdy)*180/Math.PI;return Math.round(((b+360)%360)/45)%8};
export const slopeDeg=(dzdx,dzdy)=>Math.atan(Math.hypot(dzdx,dzdy))*180/Math.PI;

/* echte Lawinenprobleme (ohne „kein ausgeprägtes“/„günstig“) */
export const realProblems=list=>(list||[]).filter(p=>PROBLEMS[p.problemType]&&!NONE.has(p.problemType));

/* passt ein Hang (Höhe, Richtung) zu einem der Probleme? Ohne Richtungsangabe gelten alle Richtungen. */
export const hits=(problems,ele,asp)=>problems.some(p=>inBand(ele,p.elevation)&&(!p.aspects?.length||p.aspects.includes(ASPECTS[asp])));

/* Höhenangabe eines Problems als Text-Schlüssel und Werte, z. B. ['über {a} m',{a:2400}] */
export function bandKey(el){
  const lo=el?.lowerBound,hi=el?.upperBound,v=x=>x==='treeline'?null:+x;
  if(lo!=null&&hi!=null)return['{a}–{b} m',{a:v(lo)??2000,b:v(hi)??2000}];
  if(lo!=null)return lo==='treeline'?['über der Waldgrenze',{}]:['über {a} m',{a:v(lo)}];
  if(hi!=null)return hi==='treeline'?['unter der Waldgrenze',{}]:['unter {a} m',{a:v(hi)}];
  return['alle Höhen',{}];
}
