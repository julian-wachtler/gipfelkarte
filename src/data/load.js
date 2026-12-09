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

export async function loadAll(force){
  try{await loadPeaks(force);src('Gipfel',S.peakSrc==='static'?`Gipfel: ${fmt(S.peaks.length)} aus OSM (Stand ${S.staticAt?new Date(S.staticAt).toLocaleDateString('de-DE'):'?'}) ✓`:S.peakSrc==='wd'?`Gipfel: ${fmt(S.peaks.length)} aus Wikidata (OSM-Server überlastet – „Daten neu laden“ versucht es später erneut) ✓`:`Gipfel: ${fmt(S.peaks.filter(p=>p.name).length)} benannte, ${fmt(S.peaks.filter(p=>!p.name).length)} unbenannte (OSM) ✓`)}
  catch(e){
    S.peaks=FALLBACK.map(([name,lat,lon,ele])=>{const m=muniOf(lon,lat);return{id:'f-'+name,name,it:'',ele,est:false,lat,lon,wiki:'',m,t:MUNI[m].t}});
    src('Gipfel',`Gipfel: OpenStreetMap nicht erreichbar, zeige ${FALLBACK.length} Hauptgipfel. Fehler: ${e.message}`);
    status('OpenStreetMap nicht erreichbar – Details unten in der Seitenleiste.');refresh();dispatchEvent(new Event('gk:peaks'));
    await Promise.all([loadAval().catch(()=>{}),loadSnow().catch(()=>{})]);refresh();return}
  map.getSource('huts')?.setData(hutGeo());refresh();dispatchEvent(new Event('gk:peaks'));
  const step=async(fn,k,label)=>{try{await fn(force);refresh();if(S.sel)renderCard()}catch(e){src(k,`${label}: nicht verfügbar (${e.message})`)}};
  await Promise.all([step(loadAval,'Aval','Lawinen'),step(loadSnow,'Snow','Schnee')]);
  await step(loadDiff,'Diff','Schwierigkeit');
}
