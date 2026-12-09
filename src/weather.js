/* ---------- Wetter für einen Tourentag: Vorhersage (≤ 16 Tage) oder Klimawerte (ohne DOM, testbar) ---------- */
export const wmo=c=>c===0?'Klar':c===1?'Überwiegend klar':c===2?'Teils bewölkt':c===3?'Bedeckt':c<=48?'Nebel':c<=57?'Nieselregen':c<=67?'Regen':c<=77?'Schnee':c<=82?'Regenschauer':c<=86?'Schneeschauer':'Gewitter';
export const FC_DAYS=16;
const pad=n=>String(n).padStart(2,'0');
export const isoDay=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
/* ganze Kalendertage von heute bis zum Datum (lokale Zeit), negativ = vergangen */
export function daysUntil(date,now=new Date()){
  const[y,m,d]=String(date).split('-').map(Number);if(!y||!m||!d)return NaN;
  return Math.round((Date.UTC(y,m-1,d)-Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()))/864e5);
}
/* welche Art Wetterangabe passt zum Datum */
export function mode(date,now=new Date()){
  const n=daysUntil(date,now);
  return isNaN(n)?'none':n<0?'past':n<FC_DAYS?'forecast':'climate';
}

/* einen Tag aus einer Open-Meteo-Antwort (daily + hourly freezing_level_height) ziehen */
export function pickDay(j,date){
  const D=j?.daily,i=D?.time?.indexOf(date);if(i==null||i<0)return null;
  const v=k=>D[k]?.[i]??null;
  let fz=null;const H=j.hourly;
  if(H?.freezing_level_height){const xs=H.time.map((t,k)=>t.startsWith(date)&&+t.slice(11,13)>=9&&+t.slice(11,13)<=16?H.freezing_level_height[k]:null).filter(x=>x!=null);
    if(xs.length)fz=Math.round(xs.reduce((a,b)=>a+b,0)/xs.length)}
  return{code:v('weather_code'),tmax:v('temperature_2m_max'),tmin:v('temperature_2m_min'),pop:v('precipitation_probability_max'),
    prec:v('precipitation_sum'),snow:v('snowfall_sum'),wind:v('wind_speed_10m_max'),gust:v('wind_gusts_10m_max'),
    sunrise:v('sunrise'),sunset:v('sunset'),sun:v('sunshine_duration'),fz};
}
/* grobe Einschätzung für eine Bergtour aus der Tagesvorhersage */
export function verdict(d){
  if(!d)return null;
  const bad=(d.code!=null&&d.code>=95)||(d.gust??0)>=70||(d.pop??0)>=70;
  const meh=(d.code!=null&&d.code>=45)||(d.gust??0)>=45||(d.pop??0)>=40;
  return bad?{k:'bad',t:'ungünstig'}:meh?{k:'meh',t:'mäßig'}:{k:'good',t:'gut'};
}

/* Klimawerte: alle Jahre im Archiv, ±win Tage um denselben Kalendertag */
export function climate(j,date,win=3){
  const D=j?.daily;if(!D?.time?.length)return null;
  const[,m,d]=String(date).split('-').map(Number);
  const doy=(mm,dd)=>Date.UTC(2001,mm-1,dd)/864e5;            // Jahr ohne 29. Februar
  const t0=doy(m,m===2&&d===29?28:d);
  const rows=[];
  D.time.forEach((t,i)=>{const[,mm,dd]=t.split('-').map(Number);if(mm===2&&dd===29)return;
    let k=Math.abs(doy(mm,dd)-t0);k=Math.min(k,365-k);if(k<=win)rows.push(i)});
  if(!rows.length)return null;
  const avg=k=>{const xs=rows.map(i=>D[k]?.[i]).filter(x=>x!=null);return xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:null};
  const share=(k,th)=>{const xs=rows.map(i=>D[k]?.[i]).filter(x=>x!=null);return xs.length?Math.round(xs.filter(x=>x>=th).length/xs.length*100):null};
  const years=new Set(rows.map(i=>D.time[i].slice(0,4)));
  return{tmax:avg('temperature_2m_max'),tmin:avg('temperature_2m_min'),wet:share('precipitation_sum',1),snowy:share('snowfall_sum',1),
    windy:share('wind_speed_10m_max',40),years:years.size,first:Math.min(...[...years].map(Number)),last:Math.max(...[...years].map(Number))};
}

/* ---------- Abrufe (mit Cache) ---------- */
const DAILY='weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,snowfall_sum,wind_speed_10m_max,wind_gusts_10m_max,sunrise,sunset,sunshine_duration';
const ll=p=>`latitude=${p.lat.toFixed(4)}&longitude=${p.lon.toFixed(4)}&elevation=${Math.round(p.ele)}`;
const mem=new Map();
async function getJson(u){
  if(mem.has(u))return mem.get(u);
  const pr=fetch(u).then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.json()});
  mem.set(u,pr);try{return await pr}catch(e){mem.delete(u);throw e}
}
export async function forecastDay(p,date){
  const j=await getJson(`https://api.open-meteo.com/v1/forecast?${ll(p)}&daily=${DAILY}&hourly=freezing_level_height&start_date=${date}&end_date=${date}&timezone=Europe%2FRome`);
  return pickDay(j,date);
}
/* 10 volle Jahre Archiv; das Ergebnis pro Gipfel und Kalendertag bleibt gespeichert */
export async function climateDay(p,date,store){
  const key=`${p.lat.toFixed(2)},${p.lon.toFixed(2)},${Math.round(p.ele/100)}|${date.slice(5)}`;
  const c=store?.get('gk.clim',{})||{};if(c[key])return c[key];
  const y=new Date().getFullYear()-1;
  const j=await getJson(`https://archive-api.open-meteo.com/v1/archive?${ll(p)}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,snowfall_sum,wind_speed_10m_max&start_date=${y-9}-01-01&end_date=${y}-12-31&timezone=Europe%2FRome`);
  const r=climate(j,date);
  if(r&&store){const keys=Object.keys(c);if(keys.length>60)delete c[keys[0]];c[key]=r;store.set('gk.clim',c)}
  return r;
}
