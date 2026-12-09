import {distM} from './geo.js';

/* ---------- Gehzeit, Wegsuche und Kennzahlen einer Strecke (ohne DOM, testbar) ---------- */

/* Gehzeit in Stunden nach DIN 33466: 4 km/h, 300 Hm/h auf, 500 Hm/h ab */
export const din=(len,up,dn)=>{const h=len/4000,v=up/300+dn/500;return Math.max(h,v)+Math.min(h,v)/2};

export class Heap{constructor(){this.a=[]}get size(){return this.a.length}
  push(k,v){const a=this.a;a.push([k,v]);let i=a.length-1;while(i){const p=(i-1)>>1;if(a[p][0]<=a[i][0])break;[a[p],a[i]]=[a[i],a[p]];i=p}}
  pop(){const a=this.a,t=a[0],l=a.pop();if(a.length){a[0]=l;let i=0;for(;;){let m=i;const L=2*i+1,R=L+1;
    if(L<a.length&&a[L][0]<a[m][0])m=L;if(R<a.length&&a[R][0]<a[m][0])m=R;if(m===i)break;[a[m],a[i]]=[a[i],a[m]];i=m}}return t}}

/* schnellster Weg (Gehzeit) zwischen zwei Knoten des Wegenetzes; Knoten: {lon,lat,ele,adj:[[knoten,{len}],…]}.
   Gibt die Knotenfolge von a nach b zurück oder null, wenn b nicht erreichbar ist. */
export function shortest(a,b,maxH=12){
  if(a===b)return[a];
  const dist=new Map([[a,0]]),prev=new Map(),H=new Heap();H.push(0,a);
  while(H.size){
    const[d,u]=H.pop();if(d>(dist.get(u)??Infinity))continue;if(d>maxH)break;
    if(u===b){const path=[b];let c=b;while(prev.has(c)){c=prev.get(c);path.push(c)}return path.reverse()}
    for(const[v,w]of u.adj){
      const dz=(v.ele||0)-(u.ele||0),nd=d+din(w.len,Math.max(0,dz),Math.max(0,-dz));
      if(nd<(dist.get(v)??Infinity)){dist.set(v,nd);prev.set(v,u);H.push(nd,v)}
    }
  }
  return null;
}

/* Länge, Auf- und Abstieg (erst ab 8 m Höhenänderung gezählt, gegen Rauschen im Geländemodell),
   Gehzeit und Höhenprofil [[Meter ab Start, Höhe],…] */
export function trackStats(coords,eles){
  let len=0,up=0,dn=0,ref=eles[0]??0;const prof=coords.length?[[0,eles[0]??0]]:[];
  for(let i=1;i<coords.length;i++){
    len+=distM(coords[i-1][0],coords[i-1][1],coords[i][0],coords[i][1]);
    const e=eles[i]??ref,dz=e-ref;if(Math.abs(dz)>=8){if(dz>0)up+=dz;else dn-=dz;ref=e}
    prof.push([len,e]);
  }
  return{len,up:Math.round(up),dn:Math.round(dn),t:din(len,up,dn),km:len/1000,prof};
}
