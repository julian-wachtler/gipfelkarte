/* ---------- Sprache: Deutsch (Quelle), Italienisch, Englisch ----------
   t('deutscher Text', {platzhalter}) liefert die Übersetzung; fehlt sie, bleibt der deutsche Text.
   Platzhalter im Text: {n}, {name} … */
import DICT from './i18n/dict.js';

export const LANGS={de:'Deutsch',it:'Italiano',en:'English'};
function pick(){
  try{const s=JSON.parse(localStorage.getItem('gk.lang')||'null');if(s in LANGS)return s}catch{}
  for(const l of navigator.languages||[navigator.language||'de']){const k=String(l).slice(0,2).toLowerCase();if(k in LANGS)return k}
  return'de';
}
export const lang=pick();
export const LOC={de:'de-DE',it:'it-IT',en:'en-GB'}[lang];

export function tr(k,l,v){
  let s=l==='de'?k:(DICT[k]?.[l==='it'?0:1]??k);
  if(v)s=s.replace(/\{(\w+)\}/g,(m,x)=>v[x]??m);
  return s;
}
export const t=(k,v)=>tr(k,lang,v);
/* Zahlen mit Dezimalstelle im Format der Sprache (2,5 / 2.5) */
export const dec=(n,d=1)=>Number(n).toLocaleString(LOC,{minimumFractionDigits:d,maximumFractionDigits:d});
export const dec01=n=>Number(n).toLocaleString(LOC,{maximumFractionDigits:1});
export function setLang(l){try{localStorage.setItem('gk.lang',JSON.stringify(l))}catch{}location.reload()}

/* statisches HTML: Elemente mit data-t (Text) und data-ta="placeholder,aria-label,title" (Attribute) */
export function translateDom(root=document){
  document.documentElement.lang=lang;
  if(lang==='de')return;
  for(const el of root.querySelectorAll('[data-t]'))el.textContent=t(el.textContent.trim());
  for(const el of root.querySelectorAll('[data-ta]'))for(const a of el.dataset.ta.split(','))if(el.hasAttribute(a))el.setAttribute(a,t(el.getAttribute(a)));
}
