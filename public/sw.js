/* Service Worker der Gipfelkarte: App offline startbar, angesehene Karten bleiben verfügbar.
   - App-Hülle (index.html + gebaute Assets): beim Installieren vorab geladen
   - Seite: Netz zuerst, sonst Cache
   - gebaute Assets (Dateinamen mit Hash), Icons, Schriften: Cache zuerst
   - Kartenkacheln, Gelände, Glyphen: Cache zuerst, begrenzt
   - Kartenstil/TileJSON, Daten, Wetter/Lawinen: Netz zuerst, offline der letzte Stand */
const V='v1';   // bei Änderungen an den Cache-Regeln erhöhen
const SHELL=`gk-shell-${V}`,TILES=`gk-tiles-${V}`,DATA=`gk-data-${V}`;
const MAX_TILES=2500,MAX_DATA=300;

const assetsOf=html=>[...html.matchAll(/(?:src|href)="(\.?\/?assets\/[^"]+)"/g)].map(m=>new URL(m[1],self.registration.scope).href);
self.addEventListener('install',e=>{
  e.waitUntil((async()=>{
    const c=await caches.open(SHELL);
    const res=await fetch('./',{cache:'no-cache'});
    const html=await res.clone().text();
    await c.put('./',res);
    await c.addAll([...new Set([...assetsOf(html),'manifest.webmanifest','icons/icon-192.png'])]);
  })());
  self.skipWaiting();
});
/* nach einem neuen Build: Assets, die index.html nicht mehr nennt, aus dem Cache werfen */
async function pruneShell(html){
  const keep=new Set(assetsOf(html));if(!keep.size)return;
  const c=await caches.open(SHELL);
  for(const k of await c.keys())if(/\/assets\//.test(new URL(k.url).pathname)&&!keep.has(k.url))await c.delete(k);
}
self.addEventListener('activate',e=>{
  e.waitUntil((async()=>{
    for(const k of await caches.keys())if(k.startsWith('gk-')&&![SHELL,TILES,DATA].includes(k))await caches.delete(k);
    await self.clients.claim();
  })());
});

async function trim(name,max){
  const c=await caches.open(name),keys=await c.keys();
  for(let i=0;i<keys.length-max;i++)await c.delete(keys[i]);   // älteste zuerst (Einfügereihenfolge)
}
async function cacheFirst(req,name,max){
  const c=await caches.open(name),hit=await c.match(req,{ignoreVary:true});if(hit)return hit;   // Vary: Origin bei crossorigin-Skripten
  const res=await fetch(req);
  if(res.ok){c.put(req,res.clone());if(max)trim(name,max)}
  return res;
}
/* wait: nach so vielen ms ohne Antwort den Cache nehmen (das Netz aktualisiert ihn im Hintergrund weiter) */
async function networkFirst(req,name,max,after,wait,fresh){
  const c=await caches.open(name);
  const net=fetch(fresh?new Request(req.url,{cache:'no-cache',credentials:'same-origin'}):req).then(res=>{if(res.ok){c.put(req,res.clone());if(max)trim(name,max);if(after)after(res.clone())}return res});
  const fromCache=()=>c.match(req,{ignoreVary:true});
  if(wait){
    const slow=new Promise(r=>setTimeout(r,wait)).then(fromCache);
    const first=await Promise.race([net.catch(()=>null),slow]);
    if(first)return first;
  }
  try{return await net}catch(err){const hit=await fromCache();if(hit)return hit;throw err}
}

/* echte Kacheln (Bild/Vektor/WMS); Stil- und TileJSON-Dateien derselben Server ändern sich und gehen ans Netz */
const isTile=u=>/\.(pbf|mvt|png|jpe?g|webp|woff2?)$/i.test(u.pathname)||/\/tile\//.test(u.pathname)||/getmap/i.test(u.searchParams.get('REQUEST')||'');
const TILE_HOSTS=/(^|\.)(openfreemap\.org|arcgisonline\.com|mapterhorn\.com|buergernetz\.bz\.it|amazonaws\.com|gstatic\.com)$/;
const DATA_HOSTS=/(^|\.)(open-meteo\.com|avalanche\.report|avalanches\.org|googleapis\.com)$/;

self.addEventListener('fetch',e=>{
  const req=e.request;if(req.method!=='GET')return;           // Overpass-Abfragen (POST) gehen direkt ans Netz
  const u=new URL(req.url);
  if(u.origin===self.location.origin){
    if(req.mode==='navigate'){e.respondWith(networkFirst(req,SHELL,0,r=>r.text().then(pruneShell),4000,true).catch(()=>caches.match('./',{cacheName:SHELL,ignoreVary:true})));return}
    if(/\/assets\/|\/icons\//.test(u.pathname)){e.respondWith(cacheFirst(req,SHELL));return}
    if(/\/data\//.test(u.pathname)){e.respondWith(networkFirst(req,DATA,MAX_DATA));return}
    return;
  }
  if(TILE_HOSTS.test(u.hostname)){e.respondWith(isTile(u)?cacheFirst(req,TILES,MAX_TILES):networkFirst(req,DATA,MAX_DATA));return}
  if(DATA_HOSTS.test(u.hostname)){e.respondWith(networkFirst(req,DATA,MAX_DATA));return}
});
