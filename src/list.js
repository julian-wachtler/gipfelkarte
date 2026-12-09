import GEO from './data/geo.json';
import {$,esc,fmt} from './util.js';
import {DIFF} from './config.js';
import {S,climbed,ui} from './state.js';
import {map,peakGeo,pname,visible} from './map.js';
import {renderViews} from './tours.js';

export function refresh(){
  const v=visible();
  map.getSource('peaks')?.setData(peakGeo(v));
  $('#sAll').textContent=fmt(v.length);
  $('#mCount').textContent=`${fmt(v.length)} Gipfel`;$('#fsGo').textContent=`${fmt(v.length)} Gipfel anzeigen`;
  const cl=S.peaks.filter(p=>climbed[p.id]);
  $('#sCount').textContent=cl.length;
  $('#sMax').textContent=cl.length?fmt(Math.max(...cl.map(p=>p.ele)))+' m':'–';
  $('#mStat').textContent=cl.length?`${cl.length} bestiegen · höchster ${$('#sMax').textContent}`:(ui.tal>=0?GEO.tals[ui.tal]:S.snap==='peek'?'Nach oben ziehen für die Liste':'Tippen für Details');
  const LIM=250;
  $('#list').innerHTML=v.slice(0,LIM).map(p=>`<li><button data-id="${esc(p.id)}" class="${S.sel&&S.sel.id===p.id?'on':''}">
    <span class="d ${climbed[p.id]?'c':''}"></span><span class="n"><span>${esc(pname(p))}</span><small>${esc(GEO.tals[p.t]||'')}${p.d!=null?' · '+esc(DIFF[p.d][0]):''}${p.a>0?' · Lawine '+p.a:''}${p.s!=null?` · ${p.s>=5?p.s+' cm Schnee':'schneefrei'}`:''}</small></span>
    <span class="e">${p.est?'≈':''}${fmt(p.ele)} m</span></button></li>`).join('')
    +(v.length>LIM?`<li class="more">+ ${fmt(v.length-LIM)} weitere – Suche oder Filter eingrenzen</li>`:'')
    +(!v.length&&S.peaks.length?`<li class="more">Kein Gipfel passt zu diesen Filtern.</li>`:'');
  renderViews();
}
