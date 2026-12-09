import {fmt} from '../util.js';
import {FALLBACK} from '../config.js';
import {MUNI,muniOf} from '../geo.js';
import {S,src,status} from '../state.js';
import {hutGeo,map} from '../map.js';
import {refresh} from '../list.js';
import {renderCard} from '../card.js';
import {loadPeaks} from './peaks.js';
import {loadDiff} from './diff.js';
import {loadAval} from './aval.js';
import {loadSnow} from './snow.js';
import {LOC,t} from '../i18n.js';

export async function loadAll(force){
  try{await loadPeaks(force);src('Gipfel',S.peakSrc==='static'?t('Gipfel: {n} aus OSM (Stand {d}) ✓',{n:fmt(S.peaks.length),d:S.staticAt?new Date(S.staticAt).toLocaleDateString(LOC):'?'}):S.peakSrc==='wd'?t('Gipfel: {n} aus Wikidata (OSM-Server überlastet – „Daten neu laden“ versucht es später erneut) ✓',{n:fmt(S.peaks.length)}):t('Gipfel: {a} benannte, {b} unbenannte (OSM) ✓',{a:fmt(S.peaks.filter(p=>p.name).length),b:fmt(S.peaks.filter(p=>!p.name).length)}))}
  catch(e){
    S.peaks=FALLBACK.map(([name,lat,lon,ele])=>{const m=muniOf(lon,lat);return{id:'f-'+name,name,it:'',ele,est:false,lat,lon,wiki:'',m,t:MUNI[m].t}});
    src('Gipfel',t('Gipfel: OpenStreetMap nicht erreichbar, zeige {n} Hauptgipfel. Fehler: {e}',{n:FALLBACK.length,e:e.message}));
    status(t('OpenStreetMap nicht erreichbar – Details unten in der Seitenleiste.'));refresh();dispatchEvent(new Event('gk:peaks'));
    await Promise.all([loadAval().catch(()=>{}),loadSnow().catch(()=>{})]);refresh();return}
  map.getSource('huts')?.setData(hutGeo());refresh();dispatchEvent(new Event('gk:peaks'));
  const step=async(fn,k,label)=>{try{await fn(force);refresh();if(S.sel)renderCard()}catch(e){src(k,`${t(label)}: ${t('nicht verfügbar ({e})',{e:e.message})}`)}};
  await Promise.all([step(loadAval,'Aval','Lawinen'),step(loadSnow,'Snow','Schnee')]);
  await step(loadDiff,'Diff','Schwierigkeit');
}
