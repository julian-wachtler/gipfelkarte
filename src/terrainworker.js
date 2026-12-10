/* ---------- Web Worker: Schattenkacheln, Sonnenzeiten und Fernsicht aus dem Geländemodell ----------
   Nachrichten:
   {id,type:'tile',z,x,y,t}        → {id,buf}   PNG der Schattenebene (t = Zeitpunkt in ms)
   {id,type:'day',lon,lat,iso}     → {id,spans,step}   Sonnenzeiten an einem Punkt (Minuten ab Mitternacht, Südtiroler Zeit)
   {id,type:'far',lon,lat,h,targets:[[lon,lat,ele],…]}  → {id,vis:[{i,d,az}]}  vom Standort (h = Augenhöhe) sichtbare Ziele
   {type:'cancel',id}              bricht eine wartende Kachel ab */
import {fetchDem} from './demfetch.js';
import {romeDate,sunPos} from './sun.js';
import {visiblePeaks} from './panocalc.js';
import {SHADE_A,lightAt,shadeAlpha,sunSpans,sunVec} from './shadecalc.js';

const N=128,COL=[14,26,58],MAXD=30000,ZFINE=12,STEP=5,FAR_MAX=260e3;
const CACHE_MAX=90;

/* ---------- Höhenkacheln mit Zwischenspeicher ---------- */
const cache=new Map();                                     // "z/x/y" → Promise<{h,max}|null>
function demTile(z,x,y){
  const n=2**z;if(y<0||y>=n)return Promise.resolve(null);
  x=((x%n)+n)%n;const k=`${z}/${x}/${y}`;
  let p=cache.get(k);
  if(p){cache.delete(k);cache.set(k,p);return p}        // zuletzt benutzt ans Ende
  p=fetchDem(z,x,y).then(h=>{let max=-1e9;for(let i=0;i<h.length;i++)if(h[i]>max)max=h[i];return{h,max}}).catch(()=>{cache.delete(k);return null});
  cache.set(k,p);
  while(cache.size>CACHE_MAX)cache.delete(cache.keys().next().value);
  return p;
}

/* Ausschnitt aus Kacheln einer Zoomstufe, zu einem Raster zusammengesetzt (schneller als je Abfrage die Kachel
   zu suchen); abgefragt in Pixeln dieser Zoomstufe, bilinear. Fehlende Kacheln: NaN → null. */
async function mosaic(z,tx0,ty0,tx1,ty1){
  const nx=tx1-tx0+1,ny=ty1-ty0+1,jobs=[];
  for(let ty=ty0;ty<=ty1;ty++)for(let tx=tx0;tx<=tx1;tx++)jobs.push(demTile(z,tx,ty));
  const tiles=await Promise.all(jobs),W=nx*256,H=ny*256,g=new Float32Array(W*H).fill(NaN);
  let max=-1e9;
  tiles.forEach((t,k)=>{if(!t)return;max=Math.max(max,t.max);const ox=(k%nx)*256,oy=Math.floor(k/nx)*256;
    for(let r=0;r<256;r++)g.set(t.h.subarray(r*256,r*256+256),(oy+r)*W+ox)});
  const X0=tx0*256+0.5,Y0=ty0*256+0.5;
  const get=(px,py)=>{
    const fx=px-X0,fy=py-Y0,ix=Math.floor(fx),iy=Math.floor(fy);
    if(ix<0||iy<0||ix>=W-1||iy>=H-1)return null;
    const i=iy*W+ix,a=g[i],b=g[i+1],c=g[i+W],d=g[i+W+1],ax=fx-ix,ay=fy-iy;
    const v=(a*(1-ax)+b*ax)*(1-ay)+(c*(1-ax)+d*ax)*ay;
    return v===v?v:null;                                   // NaN: keine Daten
  };
  return{get,max};
}

const latOf=(yn)=>Math.atan(Math.sinh(Math.PI*(1-2*yn)))*180/Math.PI;     // yn: 0 = Nordrand der Welt, 1 = Südrand
const mppAt=(z,lat)=>40075016.686*Math.cos(lat*Math.PI/180)/(256*2**z);

/* Gelände um einen Ausschnitt (normierte Weltkoordinaten): fein in Zoom zd, weiter weg grob */
async function terrain(zd,xn0,yn0,xn1,yn1,maxD){
  const lat=latOf((yn0+yn1)/2),mpp=mppAt(zd,lat),W=256*2**zd;
  const fine=await mosaic(zd,Math.floor(xn0*W/256)-1,Math.floor(yn0*W/256)-1,Math.floor(xn1*W/256)+1,Math.floor(yn1*W/256)+1);
  const zc=Math.max(zd-3,5),k=2**(zd-zc),Wc=W/k,mc=maxD/(mpp*k);           // Rand in Pixeln der groben Stufe
  const coarse=await mosaic(zc,Math.floor((xn0*Wc-mc)/256),Math.floor((yn0*Wc-mc)/256),Math.floor((xn1*Wc+mc)/256),Math.floor((yn1*Wc+mc)/256));
  const ele=(px,py)=>fine.get(px,py)??coarse.get(px/k,py/k);
  return{ele,mpp,W,lat,hmax:Math.max(fine.max,coarse.max)};
}

/* ---------- Schattenkachel ---------- */
let nightP=null;
const png=async cv=>(await cv.convertToBlob({type:'image/png'})).arrayBuffer();
function night(){
  return nightP??=(()=>{const c=new OffscreenCanvas(1,1),cx=c.getContext('2d');cx.fillStyle=`rgba(${COL},${SHADE_A/255})`;cx.fillRect(0,0,1,1);return png(c)})();
}
async function tile(z,x,y,t,live){
  const n=2**z,xn0=x/n,yn0=y/n,xn1=(x+1)/n,yn1=(y+1)/n;
  const lat=latOf((yn0+yn1)/2),lon=(xn0+xn1)/2*360-180;
  const sp=sunPos(new Date(t),lat,lon);
  if(sp.alt<=0)return(await night()).slice(0);          // Kopie: der Puffer wird beim Senden übergeben
  const zd=Math.min(z+1,ZFINE),s=sunVec(sp.az,sp.alt);                // 512er-Kachel: Gelände eine Stufe feiner
  const T=await terrain(zd,xn0,yn0,xn1,yn1,MAXD);if(!live())return null;
  const out=new Uint8ClampedArray(N*N*4),px0=xn0*T.W,py0=yn0*T.W,sz=(xn1-xn0)*T.W;
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){
    const v=lightAt(T.ele,px0+(i+0.5)*sz/N,py0+(j+0.5)*sz/N,T.mpp,s,{hmax:T.hmax,maxD:MAXD});
    const o=(j*N+i)*4;out[o]=COL[0];out[o+1]=COL[1];out[o+2]=COL[2];out[o+3]=shadeAlpha(v);
  }
  const small=new OffscreenCanvas(N,N);small.getContext('2d').putImageData(new ImageData(out,N,N),0,0);
  const big=new OffscreenCanvas(512,512),bx=big.getContext('2d');bx.imageSmoothingEnabled=true;bx.imageSmoothingQuality='high';
  bx.drawImage(small,0,0,512,512);
  return png(big);
}

/* ---------- Sonnenzeiten an einem Punkt ---------- */
async function day(lon,lat,iso){
  const W=256*2**ZFINE,xn=(lon+180)/360,yn=(1-Math.log(Math.tan(lat*Math.PI/180)+1/Math.cos(lat*Math.PI/180))/Math.PI)/2;
  const T=await terrain(ZFINE,xn,yn,xn,yn,MAXD),px=xn*W,py=yn*W,samples=[];
  for(let min=0;min<1440;min+=STEP){
    const sp=sunPos(romeDate(iso,min),lat,lon);
    const v=sp.alt>0?lightAt(T.ele,px,py,T.mpp,sunVec(sp.az,sp.alt),{hmax:T.hmax,maxD:MAXD}):0;
    samples.push({min,lit:v>0});
  }
  return{spans:sunSpans(samples,STEP),step:STEP,ele:T.ele(px,py)};
}

/* ---------- Fernsicht: welche fernen Gipfel sind über dem Gelände davor zu sehen ----------
   Nahe fein, weiter weg grob: bis 15 km Zoom 11, bis 60 km Zoom 10, darüber Zoom 8 (~400 m). */
const FAR_Z=[[15e3,11],[60e3,10],[FAR_MAX,8]];
async function far(lon,lat,h,targets){
  const xn=(lon+180)/360,yn=(1-Math.log(Math.tan(lat*Math.PI/180)+1/Math.cos(lat*Math.PI/180))/Math.PI)/2;
  const ms=await Promise.all(FAR_Z.map(([r,z])=>{const W=2**z,m=r/mppAt(z,lat)/256;     // Rand in Kacheln
    return mosaic(z,Math.floor(xn*W-m),Math.floor(yn*W-m),Math.floor(xn*W+m),Math.floor(yn*W+m))}));
  const px=(lo,la,z)=>{const W=256*2**z,r=la*Math.PI/180;return[(lo+180)/360*W,(1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*W]};
  const ele=(lo,la,d)=>{
    for(let k=FAR_Z.findIndex(([r])=>d<r);k>=0&&k<FAR_Z.length;k++){const[x,y]=px(lo,la,FAR_Z[k][1]),v=ms[k].get(x,y);if(v!=null)return v}
    return null;
  };
  const list=targets.map(([lo,la,e],i)=>({lon:lo,lat:la,ele:e,i}));
  /* enge Toleranz (0,03° ≈ 130 m auf 250 km); die letzten 1 % vor dem Ziel sind seine eigenen Flanken */
  return visiblePeaks({lon,lat,h},list,ele,{maxD:FAR_MAX,minD:2000,tol:0.03,skip:0.01}).map(v=>({i:v.p.i,d:Math.round(v.d),az:Math.round(v.az)}));
}

/* ---------- Nachrichten: neueste Kachel zuerst, abgebrochene fallen weg ---------- */
const queue=[],dead=new Set();let busy=false,cur=null;
async function pump(){
  if(busy)return;busy=true;
  while(queue.length){
    const m=queue.pop();cur=m.id;
    if(dead.delete(m.id)){postMessage({id:m.id,buf:null});continue}
    try{
      if(m.type==='tile'){const buf=await tile(m.z,m.x,m.y,m.t,()=>!dead.has(m.id));dead.delete(m.id);postMessage({id:m.id,buf},buf?[buf]:[])}
      else if(m.type==='far')postMessage({id:m.id,vis:await far(m.lon,m.lat,m.h,m.targets)});
      else postMessage({id:m.id,...await day(m.lon,m.lat,m.iso)});
    }catch(e){dead.delete(m.id);postMessage({id:m.id,error:String(e?.message||e)})}
  }
  busy=false;cur=null;
}
self.onmessage=({data:m})=>{
  if(m.type==='cancel'){if(m.id===cur||queue.some(q=>q.id===m.id))dead.add(m.id);return}
  queue.push(m);pump();
};
