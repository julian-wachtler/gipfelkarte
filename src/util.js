import {LOC} from './i18n.js';
export const $=s=>document.querySelector(s);
export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const store={get(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch{return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};
export const fmt=n=>Math.round(n).toLocaleString(LOC);
export const num=s=>{const m=String(s||'').replace(',','.').match(/\d+(\.\d+)?/);return m?Math.round(parseFloat(m[0])):0};
export const sleep=ms=>new Promise(r=>setTimeout(r,ms));
/* für Suchen: klein, ohne Akzente/Umlaute-Punkte, ß→ss */
export const fold=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/ß/g,'ss');
