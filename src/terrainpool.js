/* ---------- Worker für Geländerechnungen (terrainworker.js): Schatten, Sonnenzeiten, Fernsicht ----------
   Mehrere Worker, damit Kacheln parallel gerechnet werden; jede Anfrage bekommt eine eigene Nummer. */
let pool=null,seq=0;const waiting=new Map();
export function workers(){
  if(pool)return pool;
  const n=Math.max(1,Math.min(6,(navigator.hardwareConcurrency||2)-2));
  pool=Array.from({length:n},()=>{const w=new Worker(new URL('./terrainworker.js',import.meta.url),{type:'module'});
    w.onmessage=({data})=>{const r=waiting.get(data.id);if(r){waiting.delete(data.id);r(data)}};return w});
  return pool;
}
/* Anfrage an einen Worker; signal bricht sie ab (die Antwort kommt dann ohne Ergebnis) */
export function ask(w,msg,signal){
  const id=++seq;
  return new Promise(res=>{waiting.set(id,res);w.postMessage({...msg,id});
    signal?.addEventListener('abort',()=>{w.postMessage({type:'cancel',id})},{once:true})});
}
