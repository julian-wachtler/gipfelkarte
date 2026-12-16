import {$} from './util.js';
import {S,status,ui} from './state.js';
import {awayFromHome,geo,goHome,map,visible} from './map.js';
import {refresh} from './list.js';
import {select} from './card.js';
import {setRoutesGeo} from './routes.js';
import {startAR} from './ar.js';
import {t} from './i18n.js';

/* ---------- Mobile-Layout: Sheets, Snap-Punkte, Kartenabstand ---------- */
export const MQ=matchMedia('(max-width:700px)');
export const isM=()=>MQ.matches;
export const safe=()=>{const p=getComputedStyle($('#probe'));return{t:parseFloat(p.paddingTop)||0,b:parseFloat(p.paddingBottom)||0}};
/* Höhe der unteren Tab-Leiste (nur Handy); das Sheet sitzt direkt darüber */
export const navH=()=>isM()?$('#appnav').offsetHeight:0;
export const SNAP={peek:()=>$('#mhd').offsetHeight+24,half:()=>Math.round((innerHeight-navH())*0.5),full:()=>innerHeight-navH()-$('#mtop').offsetHeight-6};
export function fitPad(){return isM()?{top:24,bottom:24,left:28,right:28}:{left:400,right:innerWidth>1100?400:40,top:60,bottom:60}}
export function sheetH(){if(!isM())return 0;const c=$('#card');return c.classList.contains('show')?c.offsetHeight:$('#panel').classList.contains('under')?0:$('#panel').offsetHeight}
/* Kartenrand, den Kopfzeile und Sheets gerade verdecken */
export function mapPad(){return isM()?{top:$('#mtop').offsetHeight,bottom:sheetH()+navH(),left:0,right:0}:{top:0,bottom:0,left:0,right:0}}
/* Ziel-Kartenrand eines Flugs: während des Flugs liefert map.getPadding() nur den Zwischenstand */
let want=null;
export const flyPad=()=>(want=mapPad());
export function updatePad(){
  const b=sheetH()+navH();document.documentElement.style.setProperty('--sheet',b+'px');
  if(S.view==='quiz')return;   // das Quiz setzt seinen eigenen Kartenrand; setPadding würde zudem dessen Flug abbrechen
  /* setPadding ist ein jumpTo und bricht laufende Flüge ab (z. B. zum gerade angetippten Gipfel): nur bei echter Änderung,
     im Flug gemessen am Ziel-Kartenrand */
  const n=mapPad(),o=map.isMoving()&&want?want:map.getPadding();
  if(['top','bottom','left','right'].some(k=>Math.round(n[k])!==Math.round(o[k]))){want=n;map.setPadding(n)}
}
export function setSnap(s){
  S.snap=s;const p=$('#panel');p.dataset.snap=s;if(S.peaks.length&&[t('Nach oben ziehen für die Liste'),t('Tippen für Details')].includes($('#mStat').textContent))refresh();
  if(!isM()){p.style.height='';updatePad();return}
  p.style.height=SNAP[s]()+'px';
  $('#fab').classList.toggle('hide',s==='full');
  setTimeout(updatePad,320);document.documentElement.style.setProperty('--sheet',SNAP[s]()+navH()+'px');
}
export function layout(){
  const ctl=$('.ctl');
  if(isM()&&ctl.parentElement.id!=='fbody'){$('#fbody').appendChild(ctl);$('#dDiff').open=true;$('#dFilter').open=true}
  if(!isM()&&ctl.parentElement.id==='fbody'){$('#panel').insertBefore(ctl,$('#list'));closeFilters()}
  if(!isM())$('#panel').classList.remove('under');
  setSnap(S.snap);
}
export function cardShown(show){
  if(!show)return;
  if(isM()){$('#panel').classList.add('under');$('#card').classList.remove('tall');$('#fab').classList.remove('hide');$('#card').scrollTop=0}
  requestAnimationFrame(updatePad);
}
export function closeCard(){
  $('#card').classList.remove('show','tall');delete $('#card').dataset.pid;S.sel=null;
  if(location.hash)history.replaceState(history.state,'',location.pathname+location.search);
  S.RT=null;setRoutesGeo();
  map.getLayer('peak-sel')&&map.setFilter('peak-sel',['==',['get','id'],'']);
  $('#panel').classList.remove('under');setSnap(S.snap);refresh();
  dispatchEvent(new Event('gk:cardclose'));
}
export function openFilters(){$('#fsheet').classList.add('show');$('#scrim').classList.add('show')}
export function closeFilters(){$('#fsheet').classList.remove('show');$('#scrim').classList.remove('show')}
export function activeFilters(){return(ui.hMin!==1800||ui.hMax<4000)+(ui.tal>=0)+(ui.aval>0)+(ui.snow!=='any')+(ui.diff.length>0)+ui.only+ui.unnamed}

/* Ziehen am Griff: Sheet folgt dem Finger, rastet bei Loslassen ein */
export function dragSheet(handle,el,{onMove,onEnd}){
  let st=null;
  handle.addEventListener('pointerdown',e=>{if(!isM())return;st={y:e.clientY,h:el.offsetHeight,t:performance.now(),ly:e.clientY,lt:performance.now(),moved:false};handle.setPointerCapture(e.pointerId);el.classList.add('drag')});
  handle.addEventListener('pointermove',e=>{if(!st)return;const dy=e.clientY-st.y;if(Math.abs(dy)>5)st.moved=true;
    st.v=(e.clientY-st.ly)/Math.max(1,performance.now()-st.lt);st.ly=e.clientY;st.lt=performance.now();onMove(st,dy)});
  const up=e=>{if(!st)return;el.classList.remove('drag');const s=st;st=null;onEnd(s,e.clientY-s.y)};
  handle.addEventListener('pointerup',up);handle.addEventListener('pointercancel',up);
}
export const cardDrag={st:null,start(e){if(!isM())return;const c=$('#card');this.st={y:e.clientY,moved:false,v:0,ly:e.clientY,lt:performance.now()};c.classList.add('drag')}};
/* Suche oben, Filter-Sheet, Aktionsknöpfe */

export function init(){
for(const h of['#grip','#mhd'])dragSheet($(h),$('#panel'),{
  onMove:(s,dy)=>{$('#panel').style.height=Math.max(80,Math.min(SNAP.full(),s.h-dy))+'px'},
  onEnd:(s,dy)=>{
    const order=['peek','half','full'];
    if(!s.moved){setSnap(order[(order.indexOf(S.snap)+1)%3]);return}
    const h=s.h-dy;let best;
    if(Math.abs(s.v||0)>0.5){const i=order.indexOf(S.snap);best=order[Math.max(0,Math.min(2,i+(s.v<0?1:-1)))]}
    else best=order.reduce((a,b)=>Math.abs(SNAP[b]()-h)<Math.abs(SNAP[a]()-h)?b:a);
    setSnap(best);
  }});
document.addEventListener('pointerdown',e=>{if(e.target.id==='cgrip')cardDrag.start(e)});
document.addEventListener('pointermove',e=>{const s=cardDrag.st;if(!s)return;const dy=e.clientY-s.y;if(Math.abs(dy)>5)s.moved=true;
  s.v=(e.clientY-s.ly)/Math.max(1,performance.now()-s.lt);s.ly=e.clientY;s.lt=performance.now();
  $('#card').style.transform=dy>0?`translateY(${dy}px)`:''});
document.addEventListener('pointerup',e=>{const s=cardDrag.st;if(!s)return;cardDrag.st=null;const c=$('#card'),dy=e.clientY-s.y;
  c.classList.remove('drag');c.style.transform='';
  if(!s.moved){c.classList.toggle('tall');setTimeout(updatePad,320);return}
  if(dy>90||s.v>0.6)closeCard();else if(dy<-40){c.classList.add('tall');setTimeout(updatePad,320)}});

$('#mq').addEventListener('input',e=>{$('#q').value=e.target.value;$('#msearch').classList.toggle('has',!!e.target.value);refresh();if(S.snap==='peek')setSnap('half')});
$('#mq').addEventListener('focus',()=>{if($('#card').classList.contains('show'))closeCard();if(S.snap==='peek')setSnap('half')});
$('#mq').addEventListener('keydown',e=>{if(e.key==='Enter'){e.target.blur();const v=visible();if(v[0])select(v[0].id,true)}});
$('#mqx').onclick=()=>{$('#mq').value='';$('#q').value='';$('#msearch').classList.remove('has');refresh()};
$('#mfOpen').onclick=openFilters;$('#fsX').onclick=closeFilters;$('#scrim').onclick=closeFilters;
$('#fsGo').onclick=()=>{closeFilters();if(S.snap==='peek')setSnap('half')};
$('#fsReset').onclick=()=>$('#tReset').click();
$('#fAR').onclick=startAR;
$('#fLoc').onclick=()=>{try{geo.trigger()}catch{status(t('Standort nicht verfügbar.'))}};
$('#fSat').onclick=()=>$('#tSat').click();
$('#f3d').onclick=()=>$('#t3d').click();
$('#fN').onclick=()=>map.easeTo({bearing:0,duration:700});
map.on('rotate',()=>{const b=map.getBearing();$('#fNi').style.transform=`rotate(${-b}deg)`;$('#fN').classList.toggle('on',Math.abs(b)>2)});
$('#fHome').onclick=goHome;
map.on('moveend',()=>$('#fHome').classList.toggle('on',awayFromHome()));
MQ.addEventListener('change',layout);
addEventListener('resize',()=>{if(isM()&&!$('#panel').classList.contains('drag'))setSnap(S.snap)});
geo.on('error',()=>status(t('Standort nicht verfügbar (braucht https und Freigabe).')));


}
