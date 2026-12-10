import GEO from './data/geo.json';
import {$,esc,fmt} from './util.js';
import {DIFF,STYLES} from './config.js';
import {MUNI,bbox} from './geo.js';
import {climbed,saveClimbed,saveUi,status,ui} from './state.js';
import {applyTerrain,legend,map,paint,talLayer,visible} from './map.js';
import {refresh} from './list.js';
import {select} from './card.js';
import {loadAll} from './data/load.js';
import {setAvh} from './avalmap.js';
import {openPanoHere} from './panorama.js';
import {activeFilters,fitPad,layout} from './mobile.js';
import {lang,setLang,t} from './i18n.js';
import {getPhoto,photoIds,savePhoto} from './photos.js';
import {blobToDataUrl,dataUrlToBlob,packBook,unpackBook} from './bookio.js';

/* ---------- Bedienung ---------- */
export function syncUi(){
  $('#hMin').value=ui.hMin;$('#hMax').value=ui.hMax;$('#hO').textContent=`${fmt(ui.hMin)} – ${fmt(ui.hMax)} m`;
  $('#tal').value=ui.tal;$('#aval').value=ui.aval;$('#snow').value=ui.snow;$('#color').value=ui.color;
  for(const b of document.querySelectorAll('#diff button'))b.setAttribute('aria-pressed',ui.diff.includes(+b.dataset.d));
  if(ui.diff.length)$('#dDiff').open=true;
  for(const[id,k]of[['#tOnly','only'],['#tNo','unnamed'],['#tHuts','huts'],['#tAvh','avh'],['#t3d','d3'],['#tSat','sat']])$(id).setAttribute('aria-pressed',ui[k]);
  legend();
  const n=activeFilters();$('#mfN').textContent=n;$('#mfN').classList.toggle('on',n>0);$('#fActive').textContent=n||'';
  $('#f3d').setAttribute('aria-pressed',ui.d3);$('#fSat').setAttribute('aria-pressed',ui.sat);
}
export const set=(k,v,fn)=>{ui[k]=v;saveUi();syncUi();(fn||refresh)()};
export const hs=e=>{let a=+$('#hMin').value,b=+$('#hMax').value;if(a>b){if(e.target.id==='hMin')a=b;else b=a}ui.hMin=a;ui.hMax=b;saveUi();syncUi();refresh()};

/* Menü-Tabs (Gipfel · Ebenen · Werkzeuge); Pfeiltasten wechseln zwischen den Tabs */
export function showTab(k){
  $('#panel').dataset.tab=k;
  for(const b of document.querySelectorAll('.ptabs [role=tab]')){const on=b.dataset.tab===k;b.setAttribute('aria-selected',on);b.tabIndex=on?0:-1;$('#'+b.getAttribute('aria-controls')).hidden=!on}
}
function initTabs(){
  const tabs=[...document.querySelectorAll('.ptabs [role=tab]')];
  $('.ptabs').addEventListener('click',e=>{const b=e.target.closest('[role=tab]');if(b)showTab(b.dataset.tab)});
  $('.ptabs').addEventListener('keydown',e=>{
    const i=tabs.indexOf(document.activeElement);if(i<0)return;
    const j={ArrowRight:i+1,ArrowLeft:i-1,Home:0,End:tabs.length-1}[e.key];if(j==null)return;
    e.preventDefault();const b=tabs[(j+tabs.length)%tabs.length];showTab(b.dataset.tab);b.focus();
  });
  showTab('peaks');
}

export function init(){
initTabs();
$('#tal').innerHTML=`<option value="-1">${t('alle Täler')}</option>`+GEO.tals.map((x,i)=>`<option value="${i}">${esc(t(x))}</option>`).join('');
$('#diff').innerHTML=[1,2,3,4,5,6,7,8,0].map(k=>`<button data-d="${k}" aria-pressed="false" title="${esc(t(DIFF[k][1]))}"><i style="background:${DIFF[k][2]}"></i>${esc(t(DIFF[k][0]))}${k===0?' '+t('kein Weg'):k===8?' '+t('unbewertet'):''}</button>`).join('');
$('#lang').value=lang;$('#lang').onchange=e=>setLang(e.target.value);
$('#hMin').oninput=hs;$('#hMax').oninput=hs;
$('#tal').onchange=e=>{set('tal',+e.target.value,()=>{refresh();talLayer();
  if(ui.tal>=0){const b=bbox(MUNI.filter(m=>m.t===ui.tal).flatMap(m=>m.g));map.fitBounds([[b[0],b[1]],[b[2],b[3]]],{padding:fitPad(),pitch:ui.d3?45:0,duration:1500})}})};
$('#aval').onchange=e=>set('aval',+e.target.value);
$('#snow').onchange=e=>set('snow',e.target.value);
$('#color').onchange=e=>set('color',e.target.value,()=>{paint();refresh()});
$('#diff').onclick=e=>{const b=e.target.closest('button');if(!b)return;const d=+b.dataset.d;set('diff',ui.diff.includes(d)?ui.diff.filter(x=>x!==d):[...ui.diff,d])};
$('#tOnly').onclick=()=>set('only',!ui.only);
$('#tNo').onclick=()=>set('unnamed',!ui.unnamed);
$('#tHuts').onclick=()=>set('huts',!ui.huts,()=>{for(const l of['hut-dot','hut-label'])map.getLayer(l)&&map.setLayoutProperty(l,'visibility',ui.huts?'visible':'none')});
$('#tHere').onclick=()=>openPanoHere();
$('#tAvh').onclick=()=>set('avh',!ui.avh,()=>setAvh(ui.avh));
$('#t3d').onclick=()=>set('d3',!ui.d3,()=>applyTerrain(true));
$('#tSat').onclick=()=>set('sat',!ui.sat,()=>map.setStyle(ui.sat?STYLES.sat:STYLES.topo,{diff:false}));
$('#tReset').onclick=()=>{Object.assign(ui,{hMin:1800,hMax:4000,tal:-1,aval:0,snow:'any',diff:[],only:false});$('#q').value='';saveUi();syncUi();refresh();talLayer()};
$('#q').oninput=refresh;
$('#q').onkeydown=e=>{if(e.key==='Enter'){const v=visible();if(v[0])select(v[0].id,true)}};
$('#list').onclick=e=>{const b=e.target.closest('button[data-id]');if(b)select(b.dataset.id,true)};
$('#tRnd').onclick=()=>{const v=visible().filter(p=>p.name);if(v.length)select(v[Math.floor(Math.random()*v.length)].id,true)};
$('#reload').onclick=()=>loadAll(true);
/* Gipfelbuch-Datei mit Fotos: zum Sichern oder um das Buch auf ein anderes Gerät zu bringen */
$('#exp').onclick=async()=>{
  const photos={};
  for(const id of await photoIds()){if(!climbed[id])continue;const b=await getPhoto(id);if(b)photos[id]=await blobToDataUrl(b)}
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(packBook(climbed,photos),null,1)],{type:'application/json'}));a.download='gipfelbuch.json';
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
};
$('#impB').onclick=()=>$('#imp').click();
$('#imp').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  let book;try{book=unpackBook(JSON.parse(await f.text()))}catch{status(t('Datei konnte nicht gelesen werden.'));return}
  Object.assign(climbed,book.climbed);saveClimbed();
  let n=0;for(const[id,u]of Object.entries(book.photos)){try{await savePhoto(id,dataUrlToBlob(u));n++}catch{}}
  refresh();
  const k=Object.keys(book.climbed).length;
  status(n?t('{n} Einträge und {m} Fotos importiert.',{n:k,m:n}):t('{n} Einträge importiert.',{n:k}));
};
syncUi();layout();
loadAll(false);
}
