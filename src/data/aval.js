import {AVAL_BUL,AVAL_REG} from '../config.js';
import {dangerAt,realProblems} from '../avalcalc.js';
import {bbox,inPoly} from '../geo.js';
import {S,src} from '../state.js';
import {LOC,lang,t} from '../i18n.js';

/* ---------- Lawinengefahr (Euregio) ---------- */
export async function loadAval(){
  src('Aval',t('Lawinen: lädt …'));
  const today=new Date().toISOString().slice(0,10);
  const rj=await(await fetch(AVAL_REG)).json();
  const regs=rj.features.filter(f=>{const p=f.properties||{};return(!p.start_date||p.start_date<=today)&&(!p.end_date||p.end_date>today)})
    .map(f=>{const g=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;return{id:f.properties.id,g,bb:bbox(g)}});
  /* Bericht in der eingestellten Sprache (Regionsnamen), sonst Deutsch */
  const urls=lang==='de'?AVAL_BUL:[...AVAL_BUL.map(u=>u.replace('_de_',`_${lang}_`)),...AVAL_BUL];
  let bul=null;for(const u of urls){try{const r=await fetch(u);if(r.ok){bul=await r.json();break}}catch{}}
  if(!bul)throw new Error(t('Lagebericht nicht erreichbar'));
  const byReg={},names={},probs={};let pub='';
  for(const b of bul.bulletins||[]){pub=b.publicationTime||pub;
    const end=b.validTime?.endTime;if(end&&new Date(end)<new Date())continue;
    for(const r of b.regions||[]){byReg[r.regionID]=b.dangerRatings||[];names[r.regionID]=r.name;probs[r.regionID]=realProblems(b.avalancheProblems)}}
  /* Regionen mit Bericht – für die Gefahrenstellen auf der Karte und die Lawinenprobleme in der Gipfelkarte */
  S.avalRegs=regs.filter(r=>byReg[r.id]).map(r=>({...r,ratings:byReg[r.id],problems:probs[r.id]}));
  let n=0;
  for(const p of S.peaks){
    const reg=regs.find(r=>inPoly(p.lon,p.lat,r));p.a=null;p.ar='';p.ap=null;
    if(!reg||!byReg[reg.id])continue;
    const mx=dangerAt(byReg[reg.id],p.ele);
    p.a=mx;p.ar=names[reg.id]||'';p.ap=probs[reg.id];if(mx!=null)n++;
  }
  dispatchEvent(new Event('gk:aval'));
  src('Aval',n?t('Lawinen: Euregio-Bericht vom {d} ✓',{d:new Date(pub).toLocaleString(LOC,{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'})}):t('Lawinen: derzeit kein gültiger Bericht'));
}
