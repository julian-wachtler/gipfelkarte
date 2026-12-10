/* ---------- Panorama-Rechnung: Horizont und sichtbare Gipfel (ohne DOM, testbar) ----------
   ele(lon,lat,d) liefert die Geländehöhe (oder null); d = Entfernung vom Standort, damit nahe
   Punkte feiner aufgelöst werden können als ferne. */
export const ER=6371000,REF=0.87;                      // Erdradius, Erdkrümmung abzüglich Refraktion (wie im Gipfelsucher)
export const angleTo=(dist,dh)=>Math.atan2(dh-dist*dist/(2*ER)*REF,dist)*180/Math.PI;
export const STEPS=720;                                  // 0,5°-Schritte
const next=d=>d+30+d*0.012;

function kxy(lat){return[111320*Math.cos(lat*Math.PI/180),110540]}

/* Für jede Richtung den höchsten Höhenwinkel bis zum Ende jeder Entfernungsstaffel (kumulativ) */
export function horizonBands(o,ele,{bands=[5e3,15e3,35e3,60e3]}={}){
  const[kx,ky]=kxy(o.lat),maxD=bands[bands.length-1],out=bands.map(()=>new Float32Array(STEPS).fill(-90));
  for(let i=0;i<STEPS;i++){
    const a=i/2*Math.PI/180,s=Math.sin(a),c=Math.cos(a);let m=-90,b=0;
    for(let d=100;d<maxD;d=next(d)){
      while(d>bands[b]){out[b][i]=m;b++}
      const e=ele(o.lon+s*d/kx,o.lat+c*d/ky,d);if(e==null)continue;
      const v=angleTo(d,e-o.h);if(v>m)m=v;
    }
    for(;b<bands.length;b++)out[b][i]=m;
  }
  return out;
}

/* Gipfel, die vom Standort aus über dem Gelände davor liegen */
/* skip: Anteil der Strecke direkt vor dem Ziel, der nicht geprüft wird (Flanken des Ziels selbst; im groben
   Geländemodell fern liegender Gipfel sind sie fast so hoch wie der Gipfel). Mindestens 200 m. */
export function visiblePeaks(o,peaks,ele,{maxD=60e3,minD=250,tol=0.25,skip=0}={}){
  const[kx,ky]=kxy(o.lat),res=[];
  for(const p of peaks){
    const dx=(p.lon-o.lon)*kx,dy=(p.lat-o.lat)*ky,d=Math.hypot(dx,dy);if(d<minD||d>maxD)continue;
    const az=(Math.atan2(dx,dy)*180/Math.PI+360)%360,el=angleTo(d,p.ele-o.h),s=dx/d,c=dy/d;
    const end=d-Math.max(200,d*skip);let m=-90;for(let t=100;t<end;t=next(t)){const e=ele(o.lon+s*t/kx,o.lat+c*t/ky,t);if(e!=null){const v=angleTo(t,e-o.h);if(v>m)m=v}}
    if(el>=m-tol)res.push({p,az,el,d});
  }
  return res.sort((a,b)=>(b.p.ele-b.d/25)-(a.p.ele-a.d/25));
}

/* Beschriftungen ohne Überlappung: wichtigste zuerst, Mindestabstand in Pixeln */
export function placeLabels(list,x,minPx){
  const placed=[],out=[];
  for(const L of list){const px=x(L.az);if(placed.some(q=>Math.abs(q-px)<minPx))continue;placed.push(px);out.push({...L,x:px})}
  return out;
}

/* Fernsicht: sichtbare Ziele ({i,d,az}, i = Index in list), weiteste zuerst, je Name nur einmal (Vor- und Hauptgipfel) */
export function topFar(vis,list,n=5){
  const seen=new Set(),out=[];
  for(const v of[...vis].sort((a,b)=>b.d-a.d)){
    const q=list[v.i];if(!q||seen.has(q.name))continue;seen.add(q.name);
    out.push({...q,d:v.d,az:v.az});if(out.length>=n)break;
  }
  return out;
}
