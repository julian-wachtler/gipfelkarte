import {toggleSun} from './sunshade.js';
import {toggleRadar} from './radar.js';
import {toggleOrbit} from './orbit.js';

/* ---------- Haupt-Tab „Wetter“: Regenradar · Satellitenbild · Sonne & Schatten ----------
   Immer genau eine der drei Ansichten ist aktiv; die zuletzt gewählte merkt sich die App.
   Verlässt man den Tab, schalten sich die Werkzeuge selbst ab (gk:view). */
const TOOLS={radar:toggleRadar,orbit:toggleOrbit,sun:toggleSun};
const KEY='gk.wx';
const last=()=>{try{const k=localStorage.getItem(KEY);return k in TOOLS?k:'radar'}catch{return'radar'}};

function pick(k){
  try{localStorage.setItem(KEY,k)}catch{}
  TOOLS[k](true);          // schaltet die anderen über gk:tool ab
}

export function init(){
  document.querySelector('.wxseg').addEventListener('click',e=>{const b=e.target.closest('[data-tool]');if(b)pick(b.dataset.tool)});
  addEventListener('gk:view',e=>{if(e.detail==='weather')pick(last())});
}
