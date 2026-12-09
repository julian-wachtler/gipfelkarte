import {DEM_URL} from './config.js';

/* ---------- Geländemodell-Cache (Terrarium-Kacheln) ---------- */
export const demCache=new Map();
export const tileXY=(lon,lat,z)=>{const n=2**z,lr=lat*Math.PI/180;return[(lon+180)/360*n,(1-Math.log(Math.tan(lr)+1/Math.cos(lr))/Math.PI)/2*n]};
export const demCv=document.createElement('canvas');demCv.width=demCv.height=256;
export const demCx=demCv.getContext('2d',{willReadFrequently:true});
export async function pool(jobs,n){let i=0;await Promise.all(Array.from({length:n},async()=>{while(i<jobs.length){await jobs[i++]()}}))}
export async function demTile(z,x,y){
  const k=`${z}/${x}/${y}`,c=demCache.get(k);if(c)return c;
  const pr=(async()=>{const b=await(await fetch(DEM_URL.replace('{z}',z).replace('{x}',x).replace('{y}',y))).blob();
    const img=await createImageBitmap(b);demCx.clearRect(0,0,256,256);demCx.drawImage(img,0,0);
    const d=demCx.getImageData(0,0,256,256).data,a=new Float32Array(65536);
    for(let i=0;i<65536;i++)a[i]=d[i*4]*256+d[i*4+1]+d[i*4+2]/256-32768;return a})();
  demCache.set(k,pr);
  try{const a=await pr;demCache.set(k,a);return a}catch(e){demCache.delete(k);throw e}
}
export async function demLoad(w,s,e,n,z,onProg){
  const[x0,y0]=tileXY(w,n,z),[x1,y1]=tileXY(e,s,z),jobs=[];let done=0;
  for(let x=Math.floor(x0);x<=Math.floor(x1);x++)for(let y=Math.floor(y0);y<=Math.floor(y1);y++)
    jobs.push(()=>demTile(z,x,y).catch(()=>null).then(()=>onProg&&onProg(++done,jobs.length)));
  await pool(jobs,6);
}
export function eleAt(lon,lat,z){
  const[fx,fy]=tileXY(lon,lat,z),t=demCache.get(`${z}/${Math.floor(fx)}/${Math.floor(fy)}`);
  if(!(t instanceof Float32Array))return null;
  const px=Math.min(254.999,Math.max(0,(fx%1)*256-0.5)),py=Math.min(254.999,Math.max(0,(fy%1)*256-0.5)),ix=px|0,iy=py|0,ax=px-ix,ay=py-iy,i=iy*256+ix;
  return(t[i]*(1-ax)+t[i+1]*ax)*(1-ay)+(t[i+256]*(1-ax)+t[i+257]*ax)*ay;
}
