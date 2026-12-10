/* ---------- Gipfelbuch-Datei (ohne DOM, testbar) ----------
   Neu: {format, version:2, climbed:{id:{…}}, photos:{id:'data:image/jpeg;base64,…'}}
   Alt: nur das Einträge-Objekt {id:{…}} – wird weiter gelesen. */
export const FORMAT='gipfelkarte-gipfelbuch';
const isObj=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
const IMG=/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export const packBook=(climbed,photos={})=>({format:FORMAT,version:2,climbed,photos});
export function unpackBook(o){
  if(!isObj(o))throw new Error('Kein Gipfelbuch');
  const neu=o.format===FORMAT;
  if(neu&&!isObj(o.climbed))throw new Error('Kein Gipfelbuch');
  const climbed=Object.fromEntries(Object.entries(neu?o.climbed:o).filter(([,v])=>isObj(v)));
  const photos=neu&&isObj(o.photos)?Object.fromEntries(Object.entries(o.photos).filter(([,v])=>typeof v==='string'&&IMG.test(v))):{};
  return{climbed,photos};
}
/* data:-URL ↔ Blob */
export function dataUrlToBlob(u){
  const[head,b64]=u.split(','),type=head.slice(5).split(';')[0];
  const bin=atob(b64),a=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);
  return new Blob([a],{type});
}
export const blobToDataUrl=b=>new Promise((ok,fail)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>fail(r.error);r.readAsDataURL(b)});
