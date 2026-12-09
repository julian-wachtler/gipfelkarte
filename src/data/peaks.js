import {fmt,num,sleep,store} from '../util.js';
import {BB,MIRRORS} from '../config.js';
import {BUF,MUNI,inPoly,muniOf} from '../geo.js';
import {S,src} from '../state.js';
import {t} from '../i18n.js';
import {demCache,demTile,pool,tileXY} from '../dem.js';
import {renderRoutes} from '../routes.js';

/* ---------- Daten: Gipfel & Hütten (OpenStreetMap) ---------- */
export const deadMirror=new Set();
export async function overpass(q,label,ms=90000){
  const errs=[];
  for(let round=0;round<4;round++){
    for(const url of MIRRORS){
      if(deadMirror.has(url))continue;
      const ac=new AbortController(),to=setTimeout(()=>ac.abort(),ms),h=new URL(url).host;
      try{src(label,`${t(label)}: ${t('lädt …')} (${h}${round?', '+t('Versuch {n}',{n:round+1}):''})`);
        const r=await fetch(url,{method:'POST',body:new URLSearchParams({data:q}),signal:ac.signal});
        const txt=await r.text();
        if(txt.trimStart().startsWith('{')){const j=JSON.parse(txt);
          if(j.elements&&(j.elements.length||!j.remark))return j.elements;
          errs.push(`${h}: ${j.remark||t('leere Antwort')}`);continue}
        const msg=((txt.match(/<strong[^>]*>Error<\/strong>:?([^<]*)/i)||[])[1]||txt.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').slice(0,80)).trim();
        errs.push(`${h}: HTTP ${r.status} ${msg}`);
        /* Server dauerhaft kaputt (Datenbank fehlt) → für diese Sitzung meiden. Überlastung (HTTP 429, „rate_limited“,
           Zeitlimit) meldet Overpass mit ähnlichem Text, die ist aber nur vorübergehend: dann später erneut versuchen. */
        const busy=r.status===429||r.status===504||/rate_limited|timeout|too busy/i.test(msg);
        if(!busy&&/open64|No such file|database/i.test(msg))deadMirror.add(url);
      }catch(e){errs.push(`${h}: ${e.name==='AbortError'?t('Zeitüberschreitung'):e.message}`);if(e.name!=='AbortError'&&url!==MIRRORS[0])deadMirror.add(url)}
      finally{clearTimeout(to)}
    }
    if(MIRRORS.every(u=>deadMirror.has(u)))break;
    const wait=[6,15,30][round];if(!wait)break;
    for(let i=wait;i>0;i--){src(label,`${t(label)}: ${t('Server ausgelastet – neuer Versuch in {i} s …',{i})}`);if(S.RT?.state==='load'&&label==='Wege'){S.RT.msg=t('OSM-Server ausgelastet – neuer Versuch in {i} s …',{i});renderRoutes()}await sleep(1000)}
  }
  console.error('Overpass-Fehler:\n'+errs.join('\n'));
  throw new Error(errs.slice(-3).join(' | '));
}
/* Vorab erzeugte Daten aus dem Repo (scripts/build_data.py, wöchentlich per GitHub Action) */
export async function loadPeaksStatic(){
  const r=await fetch(import.meta.env.BASE_URL+'data/peaks.json',{cache:'no-cache'});
  if(!r.ok)throw new Error('peaks.json fehlt');
  const j=await r.json();if(!j.peaks?.length)throw new Error('peaks.json leer');
  S.peaks=j.peaks.map(p=>{const m=muniOf(p.lon,p.lat);return{it:'',wiki:'',est:false,...p,m,t:MUNI[m].t}});
  S.huts=j.huts||[];S.staticAt=j.generated||'';
}
export async function loadPeaks(force){
  if(!force){try{await loadPeaksStatic();S.peakSrc='static';return}catch(e){console.info('Keine statischen Daten:',e.message)}}
  const c=store.get('gk.peaks2',null);
  if(!force&&c&&c.p.length&&Date.now()-c.t<(c.src==='wd'?864e5:7*864e5)){S.peaks=c.p;S.huts=c.h;S.peakSrc=c.src||'osm';return}
  try{await loadPeaksOsm();S.peakSrc='osm'}
  catch(e){
    console.warn('Overpass:',e.message);
    if(c&&c.p.length&&c.src!=='wd'){S.peaks=c.p;S.huts=c.h;S.peakSrc='osm';return}   // ältere OSM-Daten weiterverwenden
    if(force){try{await loadPeaksStatic();S.peakSrc='static';return}catch{}}
    await loadPeaksWikidata();S.peakSrc='wd';
  }
  await estimateEle();
  store.set('gk.peaks2',{t:Date.now(),src:S.peakSrc,p:S.peaks,h:S.huts});
}
/* Ersatzquelle: Wikidata (Berge, Gipfel, Hügel im Raum Südtirol) */
export async function loadPeaksWikidata(){
  src('Gipfel',t('Gipfel: OSM-Server überlastet, lade aus Wikidata …'));
  const q=`SELECT ?item ?de ?it ?any ?coord ?ele ?wiki WHERE {
    SERVICE wikibase:box { ?item wdt:P625 ?coord.
      bd:serviceParam wikibase:cornerSouthWest "Point(10.38 46.21)"^^geo:wktLiteral.
      bd:serviceParam wikibase:cornerNorthEast "Point(12.48 47.10)"^^geo:wktLiteral. }
    ?item wdt:P31 ?t. VALUES ?t { wd:Q8502 wd:Q207326 wd:Q54050 }
    OPTIONAL { ?item wdt:P2044 ?ele }
    OPTIONAL { ?item rdfs:label ?de FILTER(lang(?de)="de") }
    OPTIONAL { ?item rdfs:label ?it FILTER(lang(?it)="it") }
    OPTIONAL { ?item rdfs:label ?any FILTER(lang(?any)="en") }
    OPTIONAL { ?wiki schema:about ?item; schema:isPartOf <https://de.wikipedia.org/> }
  }`;
  const r=await fetch('https://query.wikidata.org/sparql?format=json&query='+encodeURIComponent(q),{headers:{Accept:'application/sparql-results+json'}});
  if(!r.ok)throw new Error('Wikidata HTTP '+r.status);
  const rows=(await r.json()).results.bindings,by=new Map();
  for(const b of rows){
    const id='w'+b.item.value.split('/').pop(),m=b.coord.value.match(/Point\(([-\d.]+) ([-\d.]+)\)/);if(!m)continue;
    const lon=+m[1],lat=+m[2];if(!inPoly(lon,lat,BUF))continue;
    const ele=b.ele?Math.round(+b.ele.value):0,o=by.get(id);
    if(o){o.ele=Math.max(o.ele,ele);continue}
    const name=b.de?.value||b.any?.value||b.it?.value||'';if(!name||/^Q\d+$/.test(name))continue;
    const mi=muniOf(lon,lat);
    by.set(id,{id,name,it:b.it&&b.it.value!==name?b.it.value:'',ele,est:!ele,lat,lon,
      wiki:b.wiki?'de:'+decodeURIComponent(b.wiki.value.split('/wiki/')[1]).replace(/_/g,' '):'',m:mi,t:MUNI[mi].t});
  }
  S.peaks=[...by.values()];S.huts=[];
  if(!S.peaks.length)throw new Error('Wikidata: keine Gipfel');
}
export async function loadPeaksOsm(){
  const el=await overpass(`[out:json][timeout:80];(node["natural"="peak"](${BB});node["tourism"="alpine_hut"](${BB});way["tourism"="alpine_hut"](${BB}););out center tags;`,'Gipfel');
  const p=[],h=[];
  for(const e of el){
    const t=e.tags||{},lat=e.lat??e.center?.lat,lon=e.lon??e.center?.lon;
    if(lat==null||!inPoly(lon,lat,BUF))continue;
    const name=t['name:de']||t.name||'';
    if(t.natural==='peak'){const m=muniOf(lon,lat);
      p.push({id:'n'+e.id,name,it:t['name:it']&&t['name:it']!==name?t['name:it']:'',ele:num(t.ele),est:!num(t.ele),lat,lon,wiki:t.wikipedia||'',m,t:MUNI[m].t})}
    else h.push({name:name||'Hütte',ele:num(t.ele),lat,lon});
  }
  S.peaks=p;S.huts=h;
}
/* fehlende Höhen aus dem Geländemodell (Zoom 12, höchster Punkt im Umkreis) */
export async function estimateEle(){
  const miss=S.peaks.filter(p=>!p.ele);if(!miss.length)return;
  src('Gipfel',`Gipfel: schätze ${fmt(miss.length)} fehlende Höhen …`);
  const z=12,keys=new Set(miss.map(p=>{const[x,y]=tileXY(p.lon,p.lat,z);return`${Math.floor(x)}/${Math.floor(y)}`}));
  await pool([...keys].map(k=>()=>{const[x,y]=k.split('/').map(Number);return demTile(z,x,y).catch(()=>null)}),6);
  for(const p of miss){const[fx,fy]=tileXY(p.lon,p.lat,z),t=demCache.get(`${z}/${Math.floor(fx)}/${Math.floor(fy)}`);
    if(!(t instanceof Float32Array))continue;
    const px=Math.floor((fx%1)*256),py=Math.floor((fy%1)*256);let best=0;
    for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const xx=Math.min(255,Math.max(0,px+dx)),yy=Math.min(255,Math.max(0,py+dy));best=Math.max(best,t[yy*256+xx])}
    p.ele=Math.round(best)}
  S.peaks=S.peaks.filter(p=>p.ele>0);
}
