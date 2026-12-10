import {$,esc,store} from './util.js';

/* ---------- Zustand ---------- */
export const S={peaks:[],huts:[],sel:null,RT:null,routesGeo:{type:'FeatureCollection',features:[]},snap:'peek',peakSrc:'osm',view:'map',avalRegs:[],drawing:false,sun:false,radar:false,orbit:false,life:false};
export const climbed=store.get('gk.climbed',{}),srcState={};
export const DEF={hMin:1800,hMax:4000,tal:-1,aval:0,snow:'any',color:'h',diff:[],only:false,unnamed:false,huts:true,avh:false,d3:true,sat:true};
export const ui=Object.assign({},DEF,store.get('gk.ui2',{}));
export const saveUi=()=>store.set('gk.ui2',ui);
export const saveClimbed=()=>store.set('gk.climbed',climbed);
export const tours=store.get('gk.tours',[]);
export const saveTours=()=>store.set('gk.tours',tours);
export const tourFor=pid=>tours.find(t=>t.pid===pid);
export const status=t=>{const s=$('#status');s.textContent=t;s.className='status'+(t?' show':'');if(t)setTimeout(()=>{if(s.textContent===t)status('')},7000)};
export function src(k,t){srcState[k]=t;$('#src').innerHTML=Object.values(srcState).map(v=>`<span>${esc(v)}</span>`).join('')}


if(!ui.v2)Object.assign(ui,{hMin:1800,v2:true});  // neuer Standard: erst ab 1.800 m
if(ui.hMax===3900)ui.hMax=4000;                  // Ortler hat 3.905 m
ui.sat=true;                                     // jeder Start mit Satellitenbild, Umschalten gilt nur bis zum Neuladen
