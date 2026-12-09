/* ---------- Webcams nahe einem Gipfel (ohne DOM, testbar) ---------- */
import {distM} from './geo.js';

/* Richtung von a nach b in Grad (0 = Nord, im Uhrzeigersinn) */
export function bearing(lon1,lat1,lon2,lat2){
  const dx=(lon2-lon1)*Math.cos(lat1*Math.PI/180),dy=lat2-lat1;
  return(Math.atan2(dx,dy)*180/Math.PI+360)%360;
}
export const angleDiff=(a,b)=>Math.abs(((a-b+540)%360)-180);

/* Kameras im Umkreis; zuerst die, deren Bildausschnitt den Gipfel enthält, dann nach Entfernung */
export function nearCams(p,cams,{radius=25000,max=3}={}){
  return cams.map(c=>{
    const d=distM(c.lon,c.lat,p.lon,p.lat),b=bearing(c.lon,c.lat,p.lon,p.lat);
    const looks=c.dir!=null&&d>150&&angleDiff(b,c.dir)<=(c.sector||60)/2+5;
    return{cam:c,d,looks};
  }).filter(x=>x.d<=radius).sort((a,b)=>(b.looks-a.looks)||a.d-b.d).slice(0,max);
}
