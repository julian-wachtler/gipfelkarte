import maplibregl from 'maplibre-gl';
import {AV,BZB,DEM_URL} from './config.js';
import {inPoly} from './geo.js';
import {S,status,ui} from './state.js';
import {map} from './map.js';
import {MIN_SLOPE,aspectIdx,dangerAt,hits,slopeDeg} from './avalcalc.js';
import {t} from './i18n.js';

/* ---------- Kartenebene „Lawinen-Gefahrenstellen“ ----------
   Jede Kachel wird im Browser aus dem Geländemodell gerechnet: Hänge ab 30°, deren Hangrichtung und Höhe
   zu einem Lawinenproblem ihrer Region passen, in der Farbe der Gefahrenstufe dieser Höhe. */
const ZMIN=12,ZMAX=14,ALPHA=170,BLOCK=8;
let gen=0;
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const COLS=Object.fromEntries(Object.entries(AV).map(([k,v])=>[k,rgb(v[1])]));
const lonOf=(x,z)=>x/2**z*360-180;
const latOf=(y,z)=>{const n=Math.PI-2*Math.PI*y/2**z;return Math.atan(Math.sinh(n))*180/Math.PI};

let emptyP=null;
const empty=()=>emptyP??=(()=>{const c=new OffscreenCanvas(1,1);c.getContext('2d');return c.convertToBlob({type:'image/png'}).then(b=>b.arrayBuffer())})();

async function dem(z,x,y,signal){
  const r=await fetch(DEM_URL.replace('{z}',z).replace('{x}',x).replace('{y}',y),{signal});
  if(!r.ok)throw new Error(`DEM ${r.status}`);
  const img=await createImageBitmap(await r.blob()),c=new OffscreenCanvas(256,256),cx=c.getContext('2d',{willReadFrequently:true});
  cx.drawImage(img,0,0);img.close?.();
  const d=cx.getImageData(0,0,256,256).data,h=new Float32Array(65536);
  for(let i=0;i<65536;i++)h[i]=d[i*4]*256+d[i*4+1]+d[i*4+2]/256-32768;
  return h;
}

async function tile(z,x,y,signal){
  const W=lonOf(x,z),E=lonOf(x+1,z),N=latOf(y,z),So=latOf(y+1,z);
  const regs=S.avalRegs.filter(r=>r.problems.length&&r.bb[0]<=E&&r.bb[2]>=W&&r.bb[1]<=N&&r.bb[3]>=So);
  if(!regs.length)return empty();
  const h=await dem(z,x,y,signal);
  const px=40075016.686*Math.cos((N+So)/2*Math.PI/180)/(256*2**z);     // Meter pro Pixel
  /* Region je 8×8-Pixel-Block (Regionen sind viel größer als ein Block) */
  const nb=256/BLOCK,reg=new Int16Array(nb*nb);
  for(let by=0;by<nb;by++)for(let bx=0;bx<nb;bx++)
    reg[by*nb+bx]=regs.findIndex(r=>inPoly(W+(E-W)*(bx+0.5)/nb,N+(So-N)*(by+0.5)/nb,r));
  const out=new Uint8ClampedArray(65536*4);let any=false;
  for(let y0=0;y0<256;y0++){
    const yu=Math.max(0,y0-1),yd=Math.min(255,y0+1);
    for(let x0=0;x0<256;x0++){
      const r=reg[(y0/BLOCK|0)*nb+(x0/BLOCK|0)];if(r<0)continue;
      const xl=Math.max(0,x0-1),xr=Math.min(255,x0+1);
      const dzdx=(h[y0*256+xr]-h[y0*256+xl])/((xr-xl)*px),dzdy=(h[yu*256+x0]-h[yd*256+x0])/((yd-yu)*px);
      if(slopeDeg(dzdx,dzdy)<MIN_SLOPE)continue;
      const e=h[y0*256+x0],R=regs[r];
      if(!hits(R.problems,e,aspectIdx(dzdx,dzdy)))continue;
      const lvl=dangerAt(R.ratings,e);if(!lvl)continue;
      const c=COLS[lvl],i=(y0*256+x0)*4;out[i]=c[0];out[i+1]=c[1];out[i+2]=c[2];out[i+3]=ALPHA;any=true;
    }
  }
  if(!any)return empty();
  const cv=new OffscreenCanvas(256,256);cv.getContext('2d').putImageData(new ImageData(out,256,256),0,0);
  return(await cv.convertToBlob({type:'image/png'})).arrayBuffer();
}

maplibregl.addProtocol('lawhang',async(params,ac)=>{
  const[z,x,y]=params.url.replace('lawhang://','').split('?')[0].split('/').map(Number);
  return{data:await tile(z,x,y,ac.signal)};
});

const tiles=()=>[`lawhang://{z}/{x}/{y}?v=${gen}`];
function addLayer(){
  if(!ui.avh||map.getLayer('avh'))return;
  if(!map.getSource('avh'))map.addSource('avh',{type:'raster',tiles:tiles(),tileSize:256,minzoom:ZMIN,maxzoom:ZMAX,bounds:BZB});
  const firstSym=(map.getStyle().layers.find(l=>l.type==='symbol')||{}).id;
  map.addLayer({id:'avh',type:'raster',source:'avh',minzoom:11.5,paint:{'raster-opacity':0.9,'raster-fade-duration':150}},firstSym);
}
export function setAvh(on){
  if(on){addLayer();map.getLayer('avh')&&map.setLayoutProperty('avh','visibility','visible');
    status(S.avalRegs.some(r=>r.problems.length)
      ?t('Gefahrenstellen: Hänge ab 30°, deren Richtung und Höhe laut Lawinenbericht kritisch sind. Erscheinen ab Zoom 12.')
      :t('Laut Lawinenbericht gibt es derzeit keine ausgeprägten Lawinenprobleme.'))}
  else if(map.getLayer('avh'))map.setLayoutProperty('avh','visibility','none');
}
export function init(){
  map.on('style.load',addLayer);
  if(map.isStyleLoaded())addLayer();
  /* neuer Bericht → Kacheln neu rechnen */
  addEventListener('gk:aval',()=>{gen++;map.getSource('avh')?.setTiles(tiles())});
}
