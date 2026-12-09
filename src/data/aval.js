import {AVAL_BUL,AVAL_REG,AVV} from '../config.js';
import {bbox,inPoly} from '../geo.js';
import {S,src} from '../state.js';

/* ---------- Lawinengefahr (Euregio) ---------- */
export async function loadAval(){
  src('Aval','Lawinen: lädt …');
  const today=new Date().toISOString().slice(0,10);
  const rj=await(await fetch(AVAL_REG)).json();
  const regs=rj.features.filter(f=>{const p=f.properties||{};return(!p.start_date||p.start_date<=today)&&(!p.end_date||p.end_date>today)})
    .map(f=>{const g=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;return{id:f.properties.id,g,bb:bbox(g)}});
  let bul=null;for(const u of AVAL_BUL){try{const r=await fetch(u);if(r.ok){bul=await r.json();break}}catch{}}
  if(!bul)throw new Error('Lagebericht nicht erreichbar');
  const byReg={},names={};let pub='';
  for(const b of bul.bulletins||[]){pub=b.publicationTime||pub;
    const end=b.validTime?.endTime;if(end&&new Date(end)<new Date())continue;
    for(const r of b.regions||[]){byReg[r.regionID]=b.dangerRatings||[];names[r.regionID]=r.name}}
  const bound=v=>v==='treeline'?2000:+v;
  let n=0;
  for(const p of S.peaks){
    const reg=regs.find(r=>inPoly(p.lon,p.lat,r));p.a=null;p.ar='';
    if(!reg||!byReg[reg.id])continue;
    let mx=null;
    for(const d of byReg[reg.id]){const v=AVV[d.mainValue];if(v==null)continue;const el=d.elevation||{};
      if(el.lowerBound!=null&&p.ele<bound(el.lowerBound))continue;
      if(el.upperBound!=null&&p.ele>=bound(el.upperBound))continue;
      mx=mx==null?v:Math.max(mx,v)}
    p.a=mx;p.ar=names[reg.id]||'';if(mx!=null)n++;
  }
  src('Aval',n?`Lawinen: Euregio-Bericht vom ${new Date(pub).toLocaleString('de-DE',{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'})} ✓`:'Lawinen: derzeit kein gültiger Bericht');
}
