import GEO from './data/geo.json';

/* ---------- Geometrie ---------- */
export const bbox=polys=>{let a=[1e9,1e9,-1e9,-1e9];for(const p of polys)for(const[x,y]of p[0]){a=[Math.min(a[0],x),Math.min(a[1],y),Math.max(a[2],x),Math.max(a[3],y)]}return a};
export function inRing(x,y,r){let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const[xi,yi]=r[i],[xj,yj]=r[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)c=!c}return c}
export const inPoly=(x,y,o)=>x>=o.bb[0]&&x<=o.bb[2]&&y>=o.bb[1]&&y<=o.bb[3]&&o.g.some(p=>inRing(x,y,p[0])&&!p.slice(1).some(h=>inRing(x,y,h)));
export const BUF={g:GEO.buf,bb:bbox(GEO.buf)};
export const MUNI=GEO.munis.map(m=>({...m,bb:bbox(m.g),c:[(bbox(m.g)[0]+bbox(m.g)[2])/2,(bbox(m.g)[1]+bbox(m.g)[3])/2]}));
export function muniOf(lon,lat){let i=MUNI.findIndex(m=>inPoly(lon,lat,m));
  if(i<0){let b=1e9;MUNI.forEach((m,j)=>{const d=(m.c[0]-lon)**2+(m.c[1]-lat)**2;if(d<b){b=d;i=j}})}return i}
export const distM=(a,b,c,d)=>Math.hypot((c-a)*111320*Math.cos(b*Math.PI/180),(d-b)*110540);
