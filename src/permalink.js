/* ---------- Teilbare Links: #g=<Gipfel-ID> (ohne DOM, testbar) ---------- */
export function parseHash(h){
  const o={};
  for(const kv of String(h||'').replace(/^#/,'').split('&')){
    if(!kv)continue;const i=kv.indexOf('=');
    const k=decodeURIComponent(i<0?kv:kv.slice(0,i)),v=i<0?'':decodeURIComponent(kv.slice(i+1));
    if(k)o[k]=v;
  }
  return o;
}
export function buildHash(o){
  const s=Object.entries(o).filter(([,v])=>v!=null&&v!=='').map(([k,v])=>`${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
  return s?'#'+s:'';
}
/* Link auf einen Gipfel relativ zur aktuellen Seite (ohne alten Hash) */
export const peakUrl=(href,id)=>String(href).split('#')[0]+buildHash({g:id});
