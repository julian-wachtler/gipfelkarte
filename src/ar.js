import {$,fmt} from './util.js';
import {S,climbed} from './state.js';
import {select} from './card.js';
import {demLoad,eleAt} from './dem.js';
import {dec,t} from './i18n.js';
import {map,pname} from './map.js';
import {openPanoHere} from './panorama.js';

/* ---------- Kamera-Gipfelsucher (AR) ---------- */
export const ar={on:false,pos:null,h0:0,head:0,pitch:0,off:0,fov:0,hz:null,list:[],stream:null,sensor:false,hits:[],t:0};
export const ER=6371000,REF=0.87,ARR=40000;
export function arMsg(m){$('#arMsg').textContent=m||'';$('#arMsg').style.display=m?'block':'none'}
export function getPos(){return new Promise(res=>{
  if(!navigator.geolocation)return res(null);
  navigator.geolocation.getCurrentPosition(p=>res({lat:p.coords.latitude,lon:p.coords.longitude,acc:p.coords.accuracy}),()=>res(null),{enableHighAccuracy:true,timeout:12000,maximumAge:30000})})}
export function angleTo(dist,dh){return Math.atan2(dh-dist*dist/(2*ER)*REF,dist)*180/Math.PI}
export async function startAR(){
  const D=window.DeviceOrientationEvent;
  if(D&&typeof D.requestPermission==='function'){try{await D.requestPermission()}catch{}}
  $('#ar').classList.add('show');ar.on=true;ar.off=0;ar.pitch=0;ar.sensor=false;ar.fov=innerWidth<innerHeight?50:64;$('#arFov').value=ar.fov;
  arMsg(window.isSecureContext?t('Starte Kamera …'):t('Kamera & GPS brauchen https oder localhost – Vorschau ohne Kamera.'));
  if(window.isSecureContext&&navigator.mediaDevices?.getUserMedia){
    try{ar.stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});$('#arv').srcObject=ar.stream;$('#arv').play().catch(()=>{})}
    catch{arMsg(t('Kamera nicht freigegeben – Vorschau ohne Kamerabild.'))}}
  addEventListener('deviceorientationabsolute',onOri);addEventListener('deviceorientation',onOri);
  requestAnimationFrame(drawAR);
  arMsg(t('Suche Standort …'));
  const gp=window.isSecureContext?await getPos():null;
  if(!ar.on)return;
  const c=map.getCenter();ar.pos=gp||{lat:c.lat,lon:c.lng,acc:null};
  $('#arPos').textContent=gp?`GPS ±${Math.round(gp.acc)} m`:t('Kartenmitte als Standort');
  arMsg(t('Berechne Horizont …'));
  const dl=ARR/111000,dn=dl/Math.cos(ar.pos.lat*Math.PI/180);
  await demLoad(ar.pos.lon-dn,ar.pos.lat-dl,ar.pos.lon+dn,ar.pos.lat+dl,11,(a,b)=>arMsg(t('Lade Gelände {a}/{b} …',{a,b})));
  if(!ar.on)return;
  const z=11,h0=(eleAt(ar.pos.lon,ar.pos.lat,z)??0)+2;ar.h0=h0;
  const kx=111320*Math.cos(ar.pos.lat*Math.PI/180),ky=110540;
  const ray=(az,maxD)=>{const s=Math.sin(az*Math.PI/180),c=Math.cos(az*Math.PI/180);let m=-90;
    for(let d=150;d<maxD;d+=40+d*0.012){const e=eleAt(ar.pos.lon+s*d/kx,ar.pos.lat+c*d/ky,z);if(e==null)continue;m=Math.max(m,angleTo(d,e-h0))}return m};
  ar.hz=new Float32Array(720);for(let i=0;i<720;i++)ar.hz[i]=ray(i/2,ARR);
  ar.list=[];
  for(const p of S.peaks){if(!p.name)continue;
    const dx=(p.lon-ar.pos.lon)*kx,dy=(p.lat-ar.pos.lat)*ky,d=Math.hypot(dx,dy);if(d<250||d>ARR)continue;
    const az=(Math.atan2(dx,dy)*180/Math.PI+360)%360,el=angleTo(d,p.ele-h0);
    if(el>=ray(az,d-200)-0.25)ar.list.push({p,az,el,d})}
  ar.list.sort((a,b)=>(b.p.ele-b.d/25)-(a.p.ele-a.d/25));
  arMsg(ar.list.length?'':t('Von hier sind keine Gipfel aus der Datenbank sichtbar.'));
  setTimeout(()=>{if(ar.on&&!ar.sensor)arMsg(t('Kein Kompass gefunden – zum Umsehen ziehen.'))},2500);
}
export function stopAR(){
  ar.on=false;$('#ar').classList.remove('show');
  removeEventListener('deviceorientationabsolute',onOri);removeEventListener('deviceorientation',onOri);
  if(ar.stream){ar.stream.getTracks().forEach(t=>t.stop());ar.stream=null}
}
/* Blickrichtung der Handy-Rückkamera aus dem Lagesensor: h = Kompassrichtung (°), pt = Neigung über dem Horizont (°).
   Android liefert absolute Werte über deviceorientationabsolute, iOS über webkitCompassHeading; null = nicht brauchbar. */
const ori={absSeen:false};
export function orientation(e){
  if(e.beta==null||e.alpha==null)return null;
  if(e.type==='deviceorientation'&&e.webkitCompassHeading==null&&ori.absSeen)return null;
  if(e.type==='deviceorientationabsolute')ori.absSeen=true;
  const r=Math.PI/180,sa=Math.sin(e.alpha*r),ca=Math.cos(e.alpha*r),sb=Math.sin(e.beta*r),cb=Math.cos(e.beta*r),sg=Math.sin(e.gamma*r),cg=Math.cos(e.gamma*r);
  const x=-sg*ca-cg*sb*sa,y=-sg*sa+cg*sb*ca,zz=-cg*cb;
  let h=(Math.atan2(x,y)/r+360)%360;
  if(e.webkitCompassHeading!=null)h=e.webkitCompassHeading;
  return{h,pt:Math.asin(Math.max(-1,Math.min(1,zz)))/r};
}
export function onOri(e){
  const o=orientation(e);if(!o)return;const{h,pt}=o;
  if(!ar.sensor){ar.sensor=true;ar.head=h;ar.pitch=pt;return}
  const dh=((h-ar.head+540)%360)-180;ar.head=(ar.head+dh*0.2+360)%360;ar.pitch+=(pt-ar.pitch)*0.2;
}
export const DIRS=t('N,NO,O,SO,S,SW,W,NW').split(',');
export function drawAR(){
  if(!ar.on)return;requestAnimationFrame(drawAR);
  const cv=$('#arc'),dpr=devicePixelRatio||1,W=cv.clientWidth,H=cv.clientHeight;
  if(cv.width!==Math.round(W*dpr)||cv.height!==Math.round(H*dpr)){cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr)}
  const g=cv.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,W,H);
  const hd=(ar.head+ar.off+360)%360,ppd=W/ar.fov;
  const X=az=>W/2+(((az-hd+540)%360)-180)*ppd,Y=el=>H/2-(el-ar.pitch)*ppd;
  $('#arHd').textContent=`${DIRS[Math.round(hd/45)%8]} ${Math.round(hd)}°`;
  if(ar.hz){
    g.beginPath();let first=true;
    for(let a=hd-ar.fov/2-1;a<=hd+ar.fov/2+1;a+=0.5){const i=Math.round(((a%360)+360)%360*2)%720,x=X(a),y=Y(ar.hz[i]);if(first){g.moveTo(x,y);first=false}else g.lineTo(x,y)}
    g.lineWidth=4;g.strokeStyle='rgba(0,0,0,.35)';g.stroke();g.lineWidth=2;g.strokeStyle='rgba(255,255,255,.9)';g.stroke();
  }
  ar.hits=[];const placed=[];
  g.font='600 15px Barlow, sans-serif';g.textBaseline='middle';
  for(const L of ar.list){
    const x=X(L.az),y=Y(L.el);if(x<-30||x>W+30||y<-40||y>H+40)continue;
    if(placed.some(px=>Math.abs(px-x)<20))continue;placed.push(x);
    const top=Math.max(110,Math.min(y-40,H*0.42));
    g.strokeStyle='rgba(255,255,255,.85)';g.lineWidth=1.2;g.beginPath();g.moveTo(x,y-6);g.lineTo(x,top);g.stroke();
    g.fillStyle=climbed[L.p.id]?'#d42a20':'#fff';g.strokeStyle='#1d2a24';g.lineWidth=1.5;g.beginPath();g.arc(x,y,5,0,7);g.fill();g.stroke();
    g.save();g.translate(x,top-4);g.rotate(-Math.PI/3);
    const t1=pname(L.p),t2=`${fmt(L.p.ele)} m · ${dec(L.d/1000)} km`;
    g.lineWidth=4;g.strokeStyle='rgba(0,0,0,.55)';g.fillStyle='#fff';g.font='700 16px Barlow, sans-serif';g.strokeText(t1,0,-8);g.fillText(t1,0,-8);
    g.font='500 12px Barlow, sans-serif';g.strokeText(t2,0,9);g.fillText(t2,0,9);g.restore();
    ar.hits.push({x,y0:top-120,y1:y+10,p:L.p});
  }
}

export function init(){
(()=>{let drag=null;
  const el=()=>$('#arc');
  document.addEventListener('pointerdown',e=>{if(e.target.id==='arc')drag={x:e.clientX,y:e.clientY,moved:false}});
  document.addEventListener('pointermove',e=>{if(!drag||!ar.on)return;const ppd=el().clientWidth/ar.fov,dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(Math.abs(dx)+Math.abs(dy)>4)drag.moved=true;ar.off-=dx/ppd;if(!ar.sensor)ar.pitch+=dy/ppd;drag.x=e.clientX;drag.y=e.clientY});
  document.addEventListener('pointerup',e=>{if(!drag)return;const d=drag;drag=null;if(d.moved||!ar.on)return;
    const h=ar.hits.find(h=>Math.abs(h.x-e.clientX)<18&&e.clientY>h.y0&&e.clientY<h.y1);if(h){stopAR();select(h.p.id,true)}});
})();
$('#arX').onclick=stopAR;
$('#arFov').oninput=e=>ar.fov=+e.target.value;
$('#arRe').onclick=()=>{ar.off=0};
$('#arPano').onclick=()=>{const pos=ar.pos;stopAR();openPanoHere(pos)};


}
