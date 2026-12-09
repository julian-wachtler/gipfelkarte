/* ---------- GPX-Export einer Route (ohne DOM, testbar) ---------- */
const x=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const n=(v,d)=>Number(v).toFixed(d);

/* coords: [[lon,lat],…] vom Start zum Gipfel, eles: Höhen in gleicher Reihenfolge (optional) */
export function toGpx({name,desc='',coords,eles=[],start,peak}){
  const pt=(tag,[lon,lat],ele,nm)=>`<${tag} lat="${n(lat,6)}" lon="${n(lon,6)}">${ele!=null&&isFinite(ele)?`<ele>${n(ele,1)}</ele>`:''}${nm?`<name>${x(nm)}</name>`:''}</${tag}>`;
  const wpts=[];
  if(start)wpts.push(pt('wpt',start.coord,start.ele,start.name));
  if(peak)wpts.push(pt('wpt',peak.coord,peak.ele,peak.name));
  return`<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Gipfelkarte Südtirol" xmlns="http://www.topografix.com/GPX/1/1">
<metadata><name>${x(name)}</name>${desc?`<desc>${x(desc)}</desc>`:''}</metadata>
${wpts.join('\n')}
<trk><name>${x(name)}</name><trkseg>
${coords.map((c,i)=>pt('trkpt',c,eles[i])).join('\n')}
</trkseg></trk>
</gpx>
`;
}

/* Dateiname ohne Sonderzeichen, Umlaute bleiben */
export const gpxName=s=>(String(s||'route').replace(/[\\/:*?"<>|]+/g,'').replace(/\s+/g,'_').slice(0,80)||'route')+'.gpx';
