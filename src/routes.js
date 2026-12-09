import {$,esc,fmt} from './util.js';
import {DIFF} from './config.js';
import {distM} from './geo.js';
import {S,tourFor,ui} from './state.js';
import {map,pname} from './map.js';
import {overpass} from './data/peaks.js';
import {SAC} from './data/diff.js';
import {demLoad,eleAt} from './dem.js';
import {fitPad} from './mobile.js';
import {gpxName,toGpx} from './gpx.js';
import {compactRoute,sameRoute} from './tourdata.js';
import {dec,t} from './i18n.js';

/* ---------- Aufstiege: Wegenetz aus OSM + Routing mit Gehzeit (DIN 33466) ---------- */
export const RCOL=['#d42a20','#2b62c9','#1f8a4c','#e07a1f','#8a45b0'];
export const CAR=/^(unclassified|tertiary|secondary|primary|residential|living_street|service|tertiary_link|secondary_link)$/;
export const FOOT=/^(path|footway|track|steps|bridleway|via_ferrata|pedestrian)$/;
export const din=(len,up,dn)=>{const h=len/4000,v=up/300+dn/500;return Math.max(h,v)+Math.min(h,v)/2};
export const fmtT=h=>{const m=Math.round(h*60);return`${Math.floor(m/60)}:${String(m%60).padStart(2,'0')}`};
/* Kurzinfo einer Route: Gehzeit · Höhenmeter · Länge · Schwierigkeit · Wegnummern */
export const routeMeta=r=>[fmtT(r.t)+' h','↑ '+fmt(r.up)+' '+t('Hm'),dec(r.km)+' km',r.diff?t(DIFF[r.diff][0]):'',r.refs?.length?t('Weg')+' '+r.refs.join(', '):''].filter(Boolean).join(' · ');
export class Heap{constructor(){this.a=[]}get size(){return this.a.length}
  push(k,v){const a=this.a;a.push([k,v]);let i=a.length-1;while(i){const p=(i-1)>>1;if(a[p][0]<=a[i][0])break;[a[p],a[i]]=[a[i],a[p]];i=p}}
  pop(){const a=this.a,t=a[0],l=a.pop();if(a.length){a[0]=l;let i=0;for(;;){let m=i;const L=2*i+1,R=L+1;
    if(L<a.length&&a[L][0]<a[m][0])m=L;if(R<a.length&&a[R][0]<a[m][0])m=R;if(m===i)break;[a[m],a[i]]=[a[i],a[m]];i=m}}return t}}

export async function computeRoutes(p,say){
  const R=5000,ll=`${p.lat},${p.lon}`;
  say(t('Lade Wegenetz aus OpenStreetMap …'));
  const el=await overpass(`[out:json][timeout:60];(way(around:${R},${ll})["highway"~"^(path|footway|track|steps|bridleway|via_ferrata|pedestrian|unclassified|tertiary|secondary|primary|residential|living_street|service|tertiary_link|secondary_link)$"];node(around:${R},${ll})["aerialway"="station"];nwr(around:${R},${ll})["amenity"="parking"];node(around:${R+2500},${ll})["place"~"^(town|village|hamlet|locality|isolated_dwelling)$"];);out geom;`,'Wege',90000);
  const N=new Map(),pois=[],places=[];
  const node=(id,g)=>{let n=N.get(id);if(!n){n={id,lon:g.lon,lat:g.lat,adj:[],car:false,foot:false,ele:0};N.set(id,n)}return n};
  for(const e of el){
    const t=e.tags||{};
    if(e.type==='way'&&t.highway){
      if(!e.geometry||!e.nodes)continue;
      const hw=t.highway,car=CAR.test(hw)&&!(hw==='service'&&/^(private|no)$/.test(t.access||'')),foot=FOOT.test(hw);
      if((!car&&!foot)||/^(private|no)$/.test(t.foot||''))continue;
      const r=(hw==='via_ferrata'||t.via_ferrata_scale)?7:SAC[t.sac_scale]??(hw==='path'?8:1);
      for(let i=0;i<e.nodes.length;i++){
        if(!e.geometry[i])continue;
        const b=node(e.nodes[i],e.geometry[i]);if(car)b.car=true;if(foot)b.foot=true;
        if(i&&e.geometry[i-1]){const a=node(e.nodes[i-1],e.geometry[i-1]);
          const w={len:distM(a.lon,a.lat,b.lon,b.lat),r:foot?r:0,ref:foot?(t.ref||''):'',foot};a.adj.push([b,w]);b.adj.push([a,w])}
      }
    }else{
      let lat=e.lat,lon=e.lon;
      if(lat==null&&e.geometry?.length){lat=e.geometry.reduce((s,g)=>s+g.lat,0)/e.geometry.length;lon=e.geometry.reduce((s,g)=>s+g.lon,0)/e.geometry.length}
      if(lat==null)continue;const name=t['name:de']||t.name||'';
      if(t.place)places.push({name,lon,lat});else pois.push({kind:t.aerialway?'lift':'park',name,lon,lat});
    }
  }
  if(!N.size)throw new Error(t('Keine Wege rund um den Gipfel gefunden.'));
  say(t('Lade Geländemodell …'));
  const dl=R/111000+0.01,dn=dl/Math.cos(p.lat*Math.PI/180);
  await demLoad(p.lon-dn,p.lat-dl,p.lon+dn,p.lat+dl,12);
  for(const n of N.values())n.ele=eleAt(n.lon,n.lat,12)??0;
  const all=[...N.values()];
  for(const q of pois){let b=null,bd=80;for(const n of all){const d=distM(q.lon,q.lat,n.lon,n.lat);if(d<bd){bd=d;b=n}}if(b)b.poi=q}
  say(t('Berechne Aufstiege …'));
  const S={lon:p.lon,lat:p.lat,ele:p.ele,adj:[]};
  let near=all.filter(n=>n.foot&&distM(p.lon,p.lat,n.lon,n.lat)<150);
  if(!near.length){const f=all.filter(n=>n.foot).map(n=>[distM(p.lon,p.lat,n.lon,n.lat),n]).sort((a,b)=>a[0]-b[0]);if(f[0]&&f[0][0]<400)near=[f[0][1]]}
  if(!near.length)throw new Error(t('Kein markierter Weg führt bis zum Gipfel (laut OSM weglos oder Kletterei).'));
  for(const n of near)S.adj.push([n,{len:distM(p.lon,p.lat,n.lon,n.lat),r:0,ref:'',foot:true}]);
  const dist=new Map([[S,0]]),prev=new Map(),H=new Heap(),starts=[];H.push(0,S);
  while(H.size){
    const[d,u]=H.pop();if(d>dist.get(u))continue;if(d>7)break;
    if(u!==S&&(u.car||u.poi)){starts.push(u);if(!(u.poi&&u.poi.kind==='lift'&&!u.car))continue}
    for(const[v,w]of u.adj){
      const dz=u.ele-v.ele,nd=d+din(w.len,Math.max(0,dz),Math.max(0,-dz))*(w.r===7?1.3:1);
      if(nd<(dist.get(v)??Infinity)){dist.set(v,nd);prev.set(v,[u,w]);H.push(nd,v)}
    }
  }
  const cands=starts.map(s=>{
    const path=[s],edges=[];let c=s;while(prev.has(c)){const[u,w]=prev.get(c);edges.push(w);path.push(u);c=u}
    let len=0,up=0,dn=0,ref=path[0].ele,diff=0;const prof=[[0,path[0].ele]],refs=[];
    for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],w=edges[i-1];len+=w.len;
      const dz=b.ele-ref;if(Math.abs(dz)>=8){if(dz>0)up+=dz;else dn-=dz;ref=b.ele}
      if(w.r&&w.r<=6)diff=Math.max(diff,w.r);if(w.r===7&&diff<7)diff=diff>=5?diff:7;
      for(const x of String(w.ref).split(';'))if(x&&!refs.includes(x))refs.push(x);
      prof.push([len,b.ele])}
    const pl=places.map(q=>[distM(q.lon,q.lat,s.lon,s.lat),q]).filter(x=>x[1].name&&x[0]<3500).sort((a,b)=>a[0]-b[0])[0];
    const from=s.poi?.kind==='lift'?`${t('Seilbahn')} ${s.poi.name||t('(Station)')}`:s.poi?.kind==='park'?`${t('Parkplatz')} ${s.poi.name||(pl?pl[1].name:'')}`.trim():pl?t('ab {place}',{place:pl[1].name}):t('ab Straße');
    return{s,edges:new Set(edges),len,up,dn,t:din(len,up,dn),diff,refs:refs.slice(0,4),from,startEle:Math.round(s.ele),prof,
      coords:path.map(n=>[n.lon,n.lat])};
  }).filter(c=>c.len>300&&c.up>60).sort((a,b)=>a.t-b.t);
  const pick=[];
  for(const c of cands){
    if(pick.length>=5)break;
    const ok=pick.every(o=>{let sh=0;for(const w of c.edges)if(o.edges.has(w))sh+=w.len;
      return sh/c.len<0.6&&distM(o.s.lon,o.s.lat,c.s.lon,c.s.lat)>700});
    if(ok)pick.push(c);
  }
  pick.forEach((c,i)=>{c.col=RCOL[i];c.letter='ABCDE'[i];c.km=c.len/1000});
  return pick;
}
export function setRoutesGeo(){
  const L=S.RT?.state==='ok'?S.RT.list:[];
  S.routesGeo={type:'FeatureCollection',features:L.flatMap((r,i)=>[
    {type:'Feature',geometry:{type:'LineString',coordinates:r.coords},properties:{col:r.col,on:S.RT.sel===i}},
    {type:'Feature',geometry:{type:'Point',coordinates:r.coords[0]},properties:{col:r.col,on:S.RT.sel===i,lbl:`${r.letter} · ${fmtT(r.t)} h`}}])};
  map.getSource('routes')?.setData(S.routesGeo);
}
export function profileSvg(r){
  const P=r.prof,mx=P[P.length-1][0]||1,lo=Math.min(...P.map(x=>x[1])),hi=Math.max(...P.map(x=>x[1])),rg=Math.max(50,hi-lo);
  const pts=P.map(([d,e])=>`${(d/mx*300).toFixed(1)},${(78-(e-lo)/rg*70).toFixed(1)}`).join(' ');
  return`<div class="prof"><div class="pl"><span>${fmt(hi)} m</span><span>${fmt(lo)} m</span></div>
    <svg viewBox="0 0 300 80" preserveAspectRatio="none" aria-label="${t('Höhenprofil')}"><polygon points="0,80 ${pts} 300,80" fill="${r.col}" opacity=".18"/>
    <polyline points="${pts}" fill="none" stroke="${r.col}" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>
    <div class="pl2"><span>${esc(r.from)}</span><span>${dec(r.km)} km</span></div></div>`;
}
export function renderRoutes(){
  const el=$('#rt');if(!el||!S.sel)return;
  if(!S.RT||S.RT.pid!==S.sel.id){el.innerHTML=`<button class="rbtn" id="rtGo">${t('Aufstiege mit Gehzeit anzeigen')}</button>`;return}
  if(S.RT.state==='load'){el.innerHTML=`<div class="rmsg">${esc(S.RT.msg||t('Suche Wege …'))}</div>`;return}
  if(S.RT.state==='err'){el.innerHTML=`<div class="rmsg">${esc(S.RT.msg)}</div><button class="rbtn" id="rtGo">${t('Nochmal versuchen')}</button>`;return}
  const r=S.RT.list[S.RT.sel];
  el.innerHTML=`<h3>${t('Aufstiege')}</h3>`+S.RT.list.map((x,i)=>`<button class="rr ${S.RT.sel===i?'on':''}" data-r="${i}"><i style="background:${x.col}">${x.letter}</i>
    <span><b>${esc(x.from)}</b><small>${esc(routeMeta(x))}</small></span></button>`).join('')
    +(r?profileSvg(r)+`<button class="rbtn gpx" id="rtGpx">${t('GPX von Route {r} herunterladen',{r:r.letter})}</button>`
      +(tourFor(S.sel.id)?(sameRoute(tourFor(S.sel.id).route,compactRoute(r))?`<p class="rsaved">${t('✓ Route {r} ist für deine Tour gemerkt',{r:r.letter})}</p>`:`<button class="rbtn gpx" id="rtSave">${t('Route {r} für meine Tour merken',{r:r.letter})}</button>`):''):'')+`<p class="note">${esc(t('Gehzeit nach DIN 33466 (4 km/h, 300 Hm/h auf, 500 Hm/h ab) ohne Pausen, berechnet aus OSM-Wegen und Geländemodell. Start ab {m} m.',{m:r?fmt(r.startEle):''}))}</p>`;
}
export async function findRoutes(p){
  S.RT={pid:p.id,state:'load',msg:t('Suche Wege …')};renderRoutes();
  try{
    const list=await computeRoutes(p,m=>{if(S.RT?.pid===p.id){S.RT.msg=m;renderRoutes()}});
    if(S.RT?.pid!==p.id)return;
    if(!list.length)throw new Error(t('Keine Aufstiege von Straße, Parkplatz oder Seilbahn gefunden.'));
    S.RT={pid:p.id,state:'ok',list,sel:0};setRoutesGeo();
    const b=list.flatMap(r=>r.coords).reduce((a,[x,y])=>[Math.min(a[0],x),Math.min(a[1],y),Math.max(a[2],x),Math.max(a[3],y)],[1e9,1e9,-1e9,-1e9]);
    map.fitBounds([[b[0],b[1]],[b[2],b[3]]],{padding:fitPad(),pitch:ui.d3?50:0,duration:1600});
  }catch(e){if(S.RT?.pid!==p.id)return;
    S.RT={pid:p.id,state:'err',msg:(/HTTP|fetch|open64/.test(e.message)||e.message.includes(t('Zeitüberschreitung')))?t('OSM-Server nach mehreren Versuchen nicht erreichbar ({e}). Bitte später nochmal.',{e:e.message.slice(0,160)}):e.message}}
  renderRoutes();
}

/* gewählte Route als GPX-Datei (Start → Gipfel) */
export function routeGpx(p,r){
  return toGpx({name:`${pname(p)} – ${r.from}`,desc:`${fmtT(r.t)} h · ↑ ${fmt(r.up)} ${t('Hm')} · ${dec(r.km)} km`,
    coords:r.coords,eles:r.prof.map(x=>x[1]),start:{coord:r.coords[0],ele:r.startEle,name:r.from},peak:{coord:[p.lon,p.lat],ele:p.ele,name:pname(p)}});
}
export function downloadGpx(){
  const p=S.sel,r=S.RT?.state==='ok'&&S.RT.pid===p?.id?S.RT.list[S.RT.sel]:null;if(!r)return;
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([routeGpx(p,r)],{type:'application/gpx+xml'}));
  a.download=gpxName(`${pname(p)} ${r.letter} ${r.from}`);document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
}
