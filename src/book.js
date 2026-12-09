import {$,esc,fmt} from './util.js';
import {S,climbed} from './state.js';

/* ---------- Gipfelbuch-Tab: alle bestiegenen Gipfel ---------- */
const deDate=s=>{const[y,m,d]=String(s||'').split('-');return y&&m&&d?`${+d}.${+m}.${y}`:'ohne Datum'};
export function bookEntries(){
  return Object.entries(climbed).map(([id,c])=>{const p=S.peaks.find(x=>x.id===id);
    return{id,name:p?.name||c.name||'Gipfel',ele:p?.ele||c.ele||0,date:c.date||'',note:c.note||'',known:!!p}})
    .sort((a,b)=>(b.date||'').localeCompare(a.date||'')||b.ele-a.ele);
}
export function renderBook(){
  const E=bookEntries();
  $('#bookSub').textContent=E.length?`${E.length} bestiegen · höchster ${fmt(Math.max(...E.map(e=>e.ele)))} m`:'noch leer';
  $('#bookBody').innerHTML=!E.length?`<div class="tempty"><b>Dein Gipfelbuch ist leer</b><p>Öffne auf der Karte einen Gipfel und tippe auf <b>„Als bestiegen markieren“</b>. Datum und Notiz kannst du danach eintragen.</p><button class="tomap" data-go="map" type="button">Zur Karte</button></div>`
    :`<ul class="list blist">${E.map(e=>`<li><button data-id="${esc(e.id)}"${e.known?'':' disabled'}><span class="d c"></span>
      <span class="n"><span>${esc(e.name)}</span><small>${esc(deDate(e.date))}${e.note?' · '+esc(e.note):''}</small></span><span class="e">${fmt(e.ele)} m</span></button></li>`).join('')}</ul>`;
}
