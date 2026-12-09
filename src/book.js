import GEO from './data/geo.json';
import {$,esc,fmt} from './util.js';
import {S,climbed} from './state.js';
import {bookStats} from './bookstats.js';

/* ---------- Gipfelbuch-Ansicht: Statistik und alle bestiegenen Gipfel ---------- */
const deDate=s=>{const[y,m,d]=String(s||'').split('-');return y&&m&&d?`${+d}.${+m}.${y}`:'ohne Datum'};
export function bookEntries(){
  return Object.entries(climbed).map(([id,c])=>{const p=S.peaks.find(x=>x.id===id);
    return{id,name:p?.name||c.name||'Gipfel',ele:p?.ele||c.ele||0,date:c.date||'',note:c.note||'',up:c.up||0,known:!!p}})
    .sort((a,b)=>(b.date||'').localeCompare(a.date||'')||b.ele-a.ele);
}
const bar=(done,total)=>`<span class="bar" role="img" aria-label="${done} von ${total}"><i style="width:${total?Math.max(done?3:0,Math.round(done/total*100)):0}%"></i></span>`;
function statsHtml(E){
  const s=bookStats(E,S.peaks,GEO.tals),maxY=Math.max(1,...s.years.map(y=>y.n));
  const tile=(v,l)=>`<div><span class="num">${v}</span><small>${l}</small></div>`;
  const talRow=x=>`<li><span>${esc(x.name)}</span>${bar(x.done,x.total)}<b>${x.done}/${x.total}</b></li>`;
  const started=s.tals.filter(x=>x.done),rest=s.tals.filter(x=>!x.done);
  return`<div class="bstats">
    <div class="btiles">${tile(s.n,'Gipfel')}${tile(s.highest?fmt(s.highest)+' m':'–','höchster')}${tile(s.thisYear,'dieses Jahr')}${s.upCount?tile(fmt(s.up),`Hm aus ${s.upCount} ${s.upCount===1?'Route':'Routen'}`):''}</div>
    ${S.peaks.length?`<section class="bsec"><h3>Dreitausender</h3><div class="brow">${bar(s.k3.done,s.k3.total)}<b>${s.k3.done} von ${s.k3.total}</b></div></section>`:''}
    ${s.years.length?`<section class="bsec"><h3>Pro Jahr</h3><ul class="byears">${s.years.map(y=>`<li><span>${y.y}</span>${bar(y.n,maxY)}<b>${y.n}</b></li>`).join('')}</ul></section>`:''}
    ${S.peaks.length?`<section class="bsec"><h3>Täler</h3>${started.length?`<ul class="btals">${started.map(talRow).join('')}</ul>`:'<p class="tmut">Noch in keinem Tal ein Gipfel.</p>'}
      ${rest.length?`<details class="bmore"><summary>${rest.length} weitere Täler</summary><ul class="btals">${rest.map(talRow).join('')}</ul></details>`:''}</section>`:''}
  </div>`;
}
export function renderBook(){
  const E=bookEntries();
  $('#bookSub').textContent=E.length?`${E.length} bestiegen · höchster ${fmt(Math.max(...E.map(e=>e.ele)))} m`:'noch leer';
  const open=document.querySelector('#bookBody .bmore')?.open;
  $('#bookBody').innerHTML=!E.length?`<div class="tempty"><b>Dein Gipfelbuch ist leer</b><p>Öffne auf der Karte einen Gipfel und tippe auf <b>„Als bestiegen markieren“</b>. Datum und Notiz kannst du danach eintragen.</p><button class="tomap" data-go="map" type="button">Zur Karte</button></div>`
    :statsHtml(E)+`<h3 class="th">Alle Einträge</h3><ul class="list blist">${E.map(e=>`<li><button data-id="${esc(e.id)}"${e.known?'':' disabled'}><span class="d c"></span>
      <span class="n"><span>${esc(e.name)}</span><small>${esc(deDate(e.date))}${e.note?' · '+esc(e.note):''}</small></span><span class="e">${fmt(e.ele)} m</span></button></li>`).join('')}</ul>`;
  if(open)$('#bookBody .bmore').open=true;
}
