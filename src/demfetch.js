import {DEM_URL} from './config.js';

/* ---------- Geländemodell-Kachel laden (Terrarium) → Höhen in Metern, 256×256 ----------
   Ohne DOM: läuft auch in Web Workern (OffscreenCanvas). */
export async function fetchDem(z,x,y,signal){
  const r=await fetch(DEM_URL.replace('{z}',z).replace('{x}',x).replace('{y}',y),{signal});
  if(!r.ok)throw new Error(`DEM ${r.status}`);
  const img=await createImageBitmap(await r.blob()),c=new OffscreenCanvas(256,256),cx=c.getContext('2d',{willReadFrequently:true});
  cx.drawImage(img,0,0);img.close?.();
  const d=cx.getImageData(0,0,256,256).data,h=new Float32Array(65536);
  for(let i=0;i<65536;i++)h[i]=d[i*4]*256+d[i*4+1]+d[i*4+2]/256-32768;
  return h;
}
