import GEO from './data/geo.json';
import {$,esc,fmt} from './util.js';
import {DIFF} from './config.js';
import {S,climbed,ui} from './state.js';
import {map,peakGeo,pname,visible} from './map.js';
import {renderViews} from './tours.js';
import {updateWorld} from './world.js';
import {t} from './i18n.js';

export function refresh(){
  const v=visible();
  map.getSource('peaks')?.setData(peakGeo(v));updateWorld();
  $('#sAll').textContent=fmt(v.length);
  $('#mCount').textContent=t('{n} Gipfel',{n:fmt(v.length)});$('#fsGo').textContent=t('{n} Gipfel anzeigen',{n:fmt(v.length)});
  const cl=S.peaks.filter(p=>climbed[p.id]);
  $('#sCount').textContent=cl.length;
  $('#sMax').textContent=cl.length?fmt(Math.max(...cl.map(p=>p.ele)))+' m':'–';
  $('#mStat').textContent=cl.length?t('{n} bestiegen · höchster {m}',{n:cl.length,m:$('#sMax').textContent}):(ui.tal>=0?t(GEO.tals[ui.tal]):S.snap==='peek'?t('Nach oben ziehen für die Liste'):t('Tippen für Details'));
  const LIM=250;
  $('#list').innerHTML=v.slice(0,LIM).map(p=>`<li><button data-id="${esc(p.id)}" class="${S.sel&&S.sel.id===p.id?'on':''}">
    <span class="d ${climbed[p.id]?'c':''}"></span><span class="n"><span>${esc(pname(p))}</span><small>${esc(GEO.tals[p.t]!=null?t(GEO.tals[p.t]):'')}${p.d!=null?' · '+esc(t(DIFF[p.d][0])):''}${p.a>0?' · '+t('Lawine')+' '+p.a:''}${p.s!=null?` · ${p.s>=5?esc(t('{n} cm Schnee',{n:p.s})):t('schneefrei')}`:''}</small></span>
    <span class="e">${p.est?'≈':''}${fmt(p.ele)} m</span></button></li>`).join('')
    +(v.length>LIM?`<li class="more">${esc(t('+ {n} weitere – Suche oder Filter eingrenzen',{n:fmt(v.length-LIM)}))}</li>`:'')
    +(!v.length&&S.peaks.length?`<li class="more">${t('Kein Gipfel passt zu diesen Filtern.')}</li>`:'');
  renderViews();
}
