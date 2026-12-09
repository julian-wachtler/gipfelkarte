import {$,esc,fmt} from './util.js';
import {S,climbed} from './state.js';
import {pname} from './map.js';
import {select} from './card.js';
import {demLoad,eleAt} from './dem.js';
import {horizonBands,placeLabels,visiblePeaks} from './panocalc.js';
import {dec,dec01,t} from './i18n.js';

/* ---------- Gipfelpanorama: 360° vom gewählten Gipfel aus ---------- */
const NEAR=25e3,FAR=60e3,BANDS=[4e3,12e3,30e3,FAR];
const COL=['#3a463f','#5c6b70','#8794a0','#b7c2cc'];       // nah → fern (Luftperspektive)
const DIRS=t('N,NO,O,SO,S,SW,W,NW').split(',');
const PPD=12,TOP=170,A0=-30;                              // Pixel pro Grad, Platz für Beschriftung, Start-Azimut
const pano={p:null,data:null,hits:[],run:0};

const msg=m=>{$('#panoMsg').textContent=m||'';$('#panoMsg').style.display=m?'block':'none'};
const ele=(lon,lat,d)=>d<NEAR?(eleAt(lon,lat,11)??eleAt(lon,lat,10)):eleAt(lon,lat,10);
function box(p,r){const dl=r/111000,dn=dl/Math.cos(p.lat*Math.PI/180);return[p.lon-dn,p.lat-dl,p.lon+dn,p.lat+dl]}

export async function openPano(p){
  const run=++pano.run;pano.p=p;pano.data=null;
  $('#pano').hidden=false;document.body.classList.add('panoopen');
  $('#panoT').textContent=t('Panorama vom {name}',{name:pname(p)});$('#panoS').textContent=t('{m} m · Gipfel bis {km} km',{m:fmt(p.ele),km:FAR/1000});
  const cv=$('#panoC');cv.width=cv.height=0;
  msg(t('Lade Gelände …'));
  await demLoad(...box(p,FAR),10,(a,b)=>{if(run===pano.run)msg(t('Lade Gelände {a}/{b} …',{a,b}))});
  if(run!==pano.run)return;
  await demLoad(...box(p,NEAR),11,(a,b)=>{if(run===pano.run)msg(t('Lade Gelände (Nahbereich) {a}/{b} …',{a,b}))});
  if(run!==pano.run)return;
  msg(t('Berechne Sichtlinien …'));await new Promise(r=>setTimeout(r,30));
  const o={lon:p.lon,lat:p.lat,h:p.ele+2};
  const bands=horizonBands(o,ele,{bands:BANDS});
  const vis=visiblePeaks(o,S.peaks.filter(q=>q.name&&q.id!==p.id),ele,{maxD:FAR});
  if(run!==pano.run)return;
  pano.data={bands,vis};msg(vis.length?'':t('Keine Gipfel aus der Datenbank sichtbar.'));
  draw();
  const sc=$('#panoSc');sc.scrollLeft=(180-A0)*PPD-sc.clientWidth/2;
}
export function closePano(){pano.run++;$('#pano').hidden=true;document.body.classList.remove('panoopen')}

function draw(){
  const D=pano.data;if(!D)return;
  const sc=$('#panoSc'),cv=$('#panoC');
  const near=D.bands[0],far=D.bands[D.bands.length-1];
  let hi=-90,lo=90,loFar=90,loVis=90;for(let i=0;i<720;i++){hi=Math.max(hi,far[i]);lo=Math.min(lo,near[i]);loFar=Math.min(loFar,far[i])}
  for(const v of D.vis){hi=Math.max(hi,v.el);loVis=Math.min(loVis,v.el)}
  lo=Math.max(lo,Math.min(loFar-4,loVis-1),-25);const span=hi+1-lo;   // darunter ist nur noch Nahgelände ohne Gipfel
  /* Fußzeile zuerst füllen, damit die gemessene Höhe stimmt */
  $('#panoEx').textContent=t('{x}-fach überhöht',{x:3});cv.style.height='0px';
  const W=sc.clientWidth,H=sc.clientHeight,A1=360+(-A0)+W/PPD+10,width=Math.ceil((A1-A0)*PPD);
  const ex=Math.max(1,Math.min(3,(H-TOP-36)/(span*PPD)));
  $('#panoEx').textContent=ex>1.05?t('{x}-fach überhöht',{x:dec01(ex)}):t('nicht überhöht');
  let dpr=Math.min(devicePixelRatio||1,2);while(width*H*dpr*dpr>14e6&&dpr>1)dpr-=0.25;
  cv.style.width=width+'px';cv.style.height=H+'px';cv.width=Math.round(width*dpr);cv.height=Math.round(H*dpr);
  const g=cv.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);
  const X=a=>(a-A0)*PPD,Y=e=>TOP+(hi+1-e)*PPD*ex,base=H-30;
  const sky=g.createLinearGradient(0,0,0,base);sky.addColorStop(0,'#5d8fbf');sky.addColorStop(.75,'#cfe0ec');sky.addColorStop(1,'#e9f0f3');
  g.fillStyle=sky;g.fillRect(0,0,width,H);
  const at=(arr,a)=>arr[Math.round((((a%360)+360)%360)*2)%720];
  for(let b=D.bands.length-1;b>=0;b--){
    g.beginPath();g.moveTo(X(A0),base);
    for(let a=A0;a<=A1;a+=0.5)g.lineTo(X(a),Math.min(base,Y(at(D.bands[b],a))));
    g.lineTo(X(A1),base);g.closePath();g.fillStyle=COL[b];g.fill();
  }
  // Himmelsrichtungen
  g.fillStyle='#1d2a24';g.fillRect(0,base,width,H-base);
  g.font='600 13px Barlow, sans-serif';g.textAlign='center';g.textBaseline='middle';
  for(let a=Math.ceil(A0/10)*10;a<=A1;a+=10){const n=((a%360)+360)%360,x=X(a);
    g.fillStyle='rgba(255,255,255,.55)';g.fillRect(x,base,1,n%45?5:9);
    if(n%45===0){g.font='700 14px Barlow, sans-serif';g.fillStyle=n===0?'#ff6b5f':'#fff';g.fillText(DIRS[n/45],x,base+19)}
    else{g.font='500 11px Barlow, sans-serif';g.fillStyle='rgba(255,255,255,.6)';g.fillText(n+'°',x,base+19)}}
  // Gipfel
  const list=[];for(const v of D.vis)for(const k of[-360,0,360]){const a=v.az+k;if(a>=A0&&a<=A1)list.push({...v,az:a})}
  const L=placeLabels(list,X,18);pano.hits=[];
  for(const v of L){
    const x=v.x,y=Y(v.el),top=Math.min(TOP-6,y-12);
    g.strokeStyle='rgba(255,255,255,.85)';g.lineWidth=1;g.beginPath();g.moveTo(x+.5,y-5);g.lineTo(x+.5,top);g.stroke();
    g.fillStyle=climbed[v.p.id]?'#d42a20':'#fff';g.strokeStyle='#1d2a24';g.lineWidth=1.4;g.beginPath();g.arc(x,y,4,0,7);g.fill();g.stroke();
    g.save();g.translate(x,top-3);g.rotate(-Math.PI/3);g.textAlign='left';g.textBaseline='middle';
    g.lineWidth=3.5;g.strokeStyle='rgba(0,0,0,.5)';g.fillStyle='#fff';g.font='700 14px Barlow, sans-serif';g.strokeText(pname(v.p),0,-6);g.fillText(pname(v.p),0,-6);
    g.font='500 11px Barlow, sans-serif';const t2=`${fmt(v.p.ele)} m · ${dec(v.d/1000)} km`;g.strokeText(t2,0,8);g.fillText(t2,0,8);g.restore();
    pano.hits.push({x,y0:0,y1:y+10,p:v.p});
  }
}

export function init(){
  $('#panoX').onclick=closePano;
  addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#pano').hidden)closePano()});
  const sc=$('#panoSc');
  /* endlos drehen: an den Rändern um 360° springen */
  sc.addEventListener('scroll',()=>{const f=360*PPD;if(sc.scrollLeft<5*PPD)sc.scrollLeft+=f;else if(sc.scrollLeft>(5-A0)*PPD+f)sc.scrollLeft-=f});
  /* Maus: ziehen und Mausrad drehen das Panorama (am Handy scrollt der Finger nativ) */
  let drag=null;
  sc.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse')return;drag={x:e.clientX,s:sc.scrollLeft,moved:false};sc.classList.add('grab')});
  addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.x;if(Math.abs(dx)>4)drag.moved=true;sc.scrollLeft=drag.s-dx});
  addEventListener('pointerup',()=>{if(!drag)return;setTimeout(()=>{drag=null},0);sc.classList.remove('grab')});
  sc.addEventListener('wheel',e=>{if(Math.abs(e.deltaY)>Math.abs(e.deltaX)){sc.scrollLeft+=e.deltaY;e.preventDefault()}},{passive:false});
  $('#panoC').addEventListener('click',e=>{
    if(drag?.moved)return;
    const r=e.currentTarget.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
    const h=pano.hits.find(h=>Math.abs(h.x-x)<14&&y>h.y0&&y<h.y1);if(h){closePano();select(h.p.id,true)}});
  let rt;addEventListener('resize',()=>{clearTimeout(rt);rt=setTimeout(()=>{if(!$('#pano').hidden)draw()},150)});
}
