/* ---------- Sonnenauf- und -untergang (Algorithmus wie SunCalc/NOAA, ohne DOM, testbar) ---------- */
const rad=Math.PI/180,DAY=864e5,J1970=2440588,J2000=2451545,e=rad*23.4397;
const toDays=d=>d.valueOf()/DAY-0.5+J1970-J2000;
const fromJulian=j=>new Date((j+0.5-J1970)*DAY);
const anomaly=d=>rad*(357.5291+0.98560028*d);
const eclLon=M=>{const C=rad*(1.9148*Math.sin(M)+0.02*Math.sin(2*M)+0.0003*Math.sin(3*M));return M+C+rad*102.9372+Math.PI};
const decl=l=>Math.asin(Math.sin(e)*Math.sin(l));
const J0=0.0009;

/* Horizontsenkung durch die Höhe: auf einem Gipfel sieht man die Sonne früher und länger */
export const horizon=h=>-0.833-2.076*Math.sqrt(Math.max(0,h||0))/60;

/* date: beliebige Zeit am gewünschten Tag (lokal); liefert Date-Objekte oder null bei Polartag/-nacht */
export function sunTimes(date,lat,lon,ele=0){
  const lw=rad*-lon,phi=rad*lat;
  const noonLocal=new Date(date.getFullYear(),date.getMonth(),date.getDate(),12);
  const d=toDays(noonLocal),n=Math.round(d-J0-lw/(2*Math.PI));
  const ds=J0+lw/(2*Math.PI)+n,M=anomaly(ds),L=eclLon(M),dec=decl(L);
  const Jnoon=J2000+ds+0.0053*Math.sin(M)-0.0069*Math.sin(2*L);
  const h0=rad*horizon(ele),cosw=(Math.sin(h0)-Math.sin(phi)*Math.sin(dec))/(Math.cos(phi)*Math.cos(dec));
  if(cosw<-1||cosw>1)return{rise:null,set:null,noon:fromJulian(Jnoon)};
  const w=Math.acos(cosw),Jset=J2000+J0+(w+lw)/(2*Math.PI)+n+0.0053*Math.sin(M)-0.0069*Math.sin(2*L);
  return{rise:fromJulian(Jnoon-(Jset-Jnoon)),set:fromJulian(Jset),noon:fromJulian(Jnoon)};
}
/* HH:MM in Südtiroler Zeit (Europe/Rome), unabhängig von der Zeitzone des Geräts */
export const hhmm=d=>d?d.toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Rome'}):'–';
export const dayLength=t=>t.rise&&t.set?(t.set-t.rise)/36e5:null;
