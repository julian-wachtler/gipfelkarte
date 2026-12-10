/* ---------- Gipfelfotos: ein Foto pro Gipfelbuch-Eintrag, nur auf diesem Gerät (IndexedDB) ----------
   localStorage ist für Bilder zu klein; IndexedDB speichert Blobs direkt. Fotos werden vor dem Speichern
   verkleinert, damit viele Einträge Platz haben. */
export const MAX_PX=1600,QUALITY=0.82;

/* Zielgröße: längste Seite höchstens max, Seitenverhältnis bleibt, nie vergrößern */
export function fitSize(w,h,max=MAX_PX){
  const k=Math.min(1,max/Math.max(w,h,1));
  return[Math.max(1,Math.round(w*k)),Math.max(1,Math.round(h*k))];
}

let dbP=null;
function db(){
  return dbP??=new Promise((ok,fail)=>{
    const r=indexedDB.open('gk',1);
    r.onupgradeneeded=()=>r.result.createObjectStore('photos');
    r.onsuccess=()=>ok(r.result);
    r.onerror=()=>{dbP=null;fail(r.error)};
  });
}
async function store(mode,fn){
  const d=await db();
  return new Promise((ok,fail)=>{
    const t=d.transaction('photos',mode),req=fn(t.objectStore('photos'));
    t.oncomplete=()=>ok(req?.result);t.onerror=t.onabort=()=>fail(t.error);
  });
}

export const getPhoto=id=>store('readonly',s=>s.get(id)).then(b=>b||null).catch(()=>null);
export const delPhoto=id=>store('readwrite',s=>s.delete(id));
export const savePhoto=(id,blob)=>store('readwrite',s=>s.put(blob,id));   // schon verkleinert, z. B. aus einer importierten Gipfelbuch-Datei
export const photoIds=()=>store('readonly',s=>s.getAllKeys()).then(k=>new Set(k)).catch(()=>new Set());

/* Bild verkleinern (Ausrichtung aus EXIF wird beim Dekodieren angewendet) und speichern */
export async function putPhoto(id,file){
  const img=await createImageBitmap(file,{imageOrientation:'from-image'});
  const[w,h]=fitSize(img.width,img.height);
  const c=document.createElement('canvas');c.width=w;c.height=h;
  c.getContext('2d').drawImage(img,0,0,w,h);img.close?.();
  const blob=await new Promise((ok,fail)=>c.toBlob(b=>b?ok(b):fail(new Error('toBlob')),'image/jpeg',QUALITY));
  await store('readwrite',s=>s.put(blob,id));
  navigator.storage?.persist?.().catch(()=>{});            // Browser bitten, die Fotos nicht von selbst zu löschen
  return blob;
}

/* Object-URLs je Gipfel wiederverwenden und alte freigeben */
const urls=new Map();
export function photoUrl(id,blob){
  const old=urls.get(id);if(old?.blob===blob)return old.url;
  if(old)URL.revokeObjectURL(old.url);
  if(!blob){urls.delete(id);return null}
  const url=URL.createObjectURL(blob);urls.set(id,{blob,url});return url;
}
