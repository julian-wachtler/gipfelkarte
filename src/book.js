import GEO from './data/geo.json';
import {$,esc,fmt,fold} from './util.js';
import {S,climbed} from './state.js';
import {bookStats} from './bookstats.js';
import {pname} from './map.js';
import {LOC,t} from './i18n.js';
import {getPhoto,photoIds,photoUrl} from './photos.js';

/* ---------- Gipfelbuch-Ansicht: Statistik und alle bestiegenen Gipfel ---------- */
const deDate=s=>{const[y,m,d]=String(s||'').split('-').map(Number);return y&&m&&d?new Date(y,m-1,d).toLocaleDateString(LOC):t('ohne Datum')};
export function bookEntries(){
  return Object.entries(climbed).map(([id,c])=>{const p=S.peaks.find(x=>x.id===id);
    return{id,name:p?pname(p):c.name||t('Gipfel'),alt:p?[p.name,p.it].join(' '):'',ele:p?.ele||c.ele||0,date:c.date||'',note:c.note||'',up:c.up||0,known:!!p,world:!p&&c.lat!=null,land:c.land||''}})
    .sort((a,b)=>(b.date||'').localeCompare(a.date||'')||b.ele-a.ele);
}
const bar=(done,total)=>`<span class="bar" role="img" aria-label="${esc(t('{a} von {b}',{a:done,b:total}))}"><i style="width:${total?Math.max(done?3:0,Math.round(done/total*100)):0}%"></i></span>`;
function statsHtml(E){
  const s=bookStats(E,S.peaks,GEO.tals.map(x=>t(x))),maxY=Math.max(1,...s.years.map(y=>y.n)),maxD=Math.max(1,...s.decades.map(d=>d.n));
  const yearList=`<ul class="byears">${s.years.map(y=>`<li><span>${y.y}</span>${bar(y.n,maxY)}<b>${y.n}</b></li>`).join('')}</ul>`;
  const tile=(v,l)=>`<div><span class="num">${v}</span><small>${l}</small></div>`;
  const talRow=x=>`<li><span>${esc(x.name)}</span>${bar(x.done,x.total)}<b>${x.done}/${x.total}</b></li>`;
  const started=s.tals.filter(x=>x.done),rest=s.tals.filter(x=>!x.done);
  return`<div class="bstats">
    <div class="btiles">${tile(s.n,t('Gipfel'))}${tile(s.highest?fmt(s.highest)+' m':'–',t('höchster'))}${tile(s.thisYear,t('dieses Jahr'))}${s.sumEle?tile(fmt(s.sumEle)+' m',t('Gipfelhöhen zusammen')):''}${s.upCount?tile(fmt(s.up),esc(t(s.upCount===1?'Hm aus 1 Route':'Hm aus {n} Routen',{n:s.upCount}))):''}</div>
    ${E.some(e=>e.known||e.world)?`<button class="blife" id="bLife" type="button"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9s1.3-6.4 3.8-9z"/></svg>${t('Meine Gipfel auf dem Globus')}</button>`:''}
    ${s.lands.length>1?`<section class="bsec"><h3>${t('Länder')}</h3><ul class="btals">${s.lands.map(x=>`<li><span>${esc(t(x.name))}</span>${bar(x.n,s.lands[0].n)}<b>${x.n}</b></li>`).join('')}</ul></section>`:''}
    ${S.peaks.length?`<section class="bsec"><h3>${t('Dreitausender')}</h3><div class="brow">${bar(s.k3.done,s.k3.total)}<b>${esc(t('{a} von {b}',{a:s.k3.done,b:s.k3.total}))}</b></div></section>`:''}
    ${s.decades.length>1?`<section class="bsec"><h3>${t('Pro Jahrzehnt')}</h3><ul class="byears">${s.decades.map(d=>`<li><span>${esc(t('{d}er',{d:d.d}))}</span>${bar(d.n,maxD)}<b>${d.n}</b></li>`).join('')}</ul>
      <details class="bmore"><summary>${t('Alle Jahre')}</summary>${yearList}</details></section>`
      :s.years.length?`<section class="bsec"><h3>${t('Pro Jahr')}</h3>${yearList}</section>`:''}
    ${S.peaks.length?`<section class="bsec"><h3>${t('Täler')}</h3>${started.length?`<ul class="btals">${started.map(talRow).join('')}</ul>`:`<p class="tmut">${t('Noch in keinem Tal ein Gipfel.')}</p>`}
      ${rest.length?`<details class="bmore"><summary>${esc(t('{n} weitere Täler',{n:rest.length}))}</summary><ul class="btals">${rest.map(talRow).join('')}</ul></details>`:''}</section>`:''}
  </div>`;
}
export function renderBook(){
  const E=bookEntries();
  $('#bookSub').textContent=E.length?t('{n} bestiegen · höchster {m} m',{n:E.length,m:fmt(Math.max(...E.map(e=>e.ele)))}):t('noch leer');
  const open=[...document.querySelectorAll('#bookBody details')].map(d=>d.open);
  $('#bookBody').innerHTML=!E.length?`<div class="tempty"><b>${t('Dein Gipfelbuch ist leer')}</b><p>${t('Öffne auf der Karte einen Gipfel und tippe auf <b>„Als bestiegen markieren“</b>. Datum und Notiz kannst du danach eintragen.')}</p><button class="tomap" data-go="map" type="button">${t('Zur Karte')}</button></div>`
    :statsHtml(E)+`<h3 class="th">${t('Alle Einträge')}</h3>
      <div class="bsearch"><input type="search" id="bookQ" value="${esc(bq)}" placeholder="${esc(t('Im Gipfelbuch suchen'))}" aria-label="${esc(t('Im Gipfelbuch suchen'))}" autocomplete="off" enterkeyhint="search"></div>
      <p class="tmut bnone" hidden>${t('Kein Eintrag gefunden.')}</p>
      <ul class="list blist">${E.map(e=>`<li data-s="${esc(fold([e.name,e.alt,e.land,e.land&&t(e.land)].join(' ')))}"><button data-id="${esc(e.id)}"${e.known||e.world?'':' disabled'}><span class="d c" data-ph="${esc(e.id)}"></span>
      <span class="n"><span>${esc(e.name)}</span><small>${esc(deDate(e.date))}${e.land?' · '+esc(t(e.land)):''}${e.note?' · '+esc(e.note):''}</small></span><span class="e">${fmt(e.ele)} m</span></button></li>`).join('')}</ul>`;
  document.querySelectorAll('#bookBody details').forEach((d,i)=>{if(open[i])d.open=true});
  const lb=$('#bLife');if(lb)lb.onclick=()=>import('./life.js').then(m=>m.showLife());
  const q=$('#bookQ');if(q){q.oninput=()=>{bq=q.value;filterBook()};filterBook()}
  thumbs();
}
/* Suche in den Einträgen: blendet nur Zeilen aus, Statistik bleibt */
let bq='';
function filterBook(){
  const q=fold(bq).trim();let n=0;
  for(const li of document.querySelectorAll('#bookBody .blist li')){const hit=!q||li.dataset.s.includes(q);li.hidden=!hit;n+=hit}
  $('#bookBody .bnone').hidden=n>0;
}
/* Mini-Bild statt Punkt, wenn es ein Foto gibt */
async function thumbs(){
  const ids=await photoIds();
  for(const el of document.querySelectorAll('#bookBody [data-ph]')){
    const id=el.dataset.ph;if(!ids.has(id))continue;
    const url=photoUrl(id,await getPhoto(id));if(url&&el.isConnected){el.className='bth';el.style.backgroundImage=`url("${url}")`}
  }
}
