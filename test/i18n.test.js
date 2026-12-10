import {describe,expect,it} from 'vitest';
import {readFileSync,readdirSync,statSync} from 'node:fs';
import {join} from 'node:path';
import DICT from '../src/i18n/dict.js';
import {tr} from '../src/i18n.js';
import {AV,DIFF} from '../src/config.js';
import {verdict,wmo} from '../src/weather.js';
import GEO from '../src/data/geo.json';
import {PROBLEMS,bandKey} from '../src/avalcalc.js';

const files=d=>readdirSync(d).flatMap(f=>{const p=join(d,f);return statSync(p).isDirectory()?files(p):p.endsWith('.js')?[p]:[]});
const unesc=s=>s.replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>');

/* alle Texte, die durch t() oder data-t/data-ta laufen */
function usedKeys(){
  const keys=new Set();
  for(const f of files('src')){
    if(f.endsWith('i18n.js'))continue;
    for(const m of readFileSync(f,'utf8').matchAll(/\b(?:t|tx)\('((?:[^'\\]|\\.)*)'/g))keys.add(m[1]);
  }
  const html=readFileSync('index.html','utf8');
  for(const m of html.matchAll(/<\w+[^>]*\sdata-t(?=[\s>])[^>]*>([^<]*)</g))keys.add(unesc(m[1].trim()));
  for(const m of html.matchAll(/<[^>]*data-ta="([^"]+)"[^>]*>/g))
    for(const a of m[1].split(',')){const v=m[0].match(new RegExp(`\\s${a}="([^"]*)"`));if(v)keys.add(unesc(v[1]))}
  /* Werte aus Tabellen, die erst zur Laufzeit übersetzt werden */
  for(const v of Object.values(DIFF))keys.add(v[1]);
  for(const v of Object.values(AV))keys.add(v[0]);
  for(const c of [0,1,2,3,45,51,61,71,80,85,95])keys.add(wmo(c));
  for(const d of [{code:1},{code:45},{code:95}])keys.add(verdict(d).t);
  for(const x of GEO.tals)keys.add(x);
  for(const v of Object.values(PROBLEMS))keys.add(v);
  for(const el of [{lowerBound:'1'},{upperBound:'1'},{lowerBound:'1',upperBound:'2'},{lowerBound:'treeline'},{upperBound:'treeline'},undefined])keys.add(bandKey(el)[0]);
  for(const k of ['Wege','Gipfel','Diff','Lawinen','Schnee','Weg','Hm aus 1 Route','Hm aus {n} Routen'])keys.add(k);
  for(const k of ['Gemeinden','Täler','Gipfel über 3000 m','1. Versuch','2. Versuch','3. Versuch','aufgelöst','Wie heißt die markierte Gemeinde?',
    'Wie heißt das markierte Tal?','Wie heißt der markierte Gipfel?','Seen','Pässe & Jöcher','Wie heißt der markierte See?','Wie heißt der markierte Pass bzw. das Joch?','Daten werden geladen …','Daten konnten nicht geladen werden.','Tippe den nächsten Punkt an.','Panorama von hier','Panorama von der Kartenmitte','Tippe Punkte auf die Karte – die Route folgt Wegen und Straßen.','noch 1 Versuch · 1 Tippfehler erlaubt','noch {n} Versuche · 1 Tippfehler erlaubt',
    ...Object.keys({'Alle {n} Namen stehen auf der Karte – hineinzoomen zeigt mehr. Tippe einen Punkt an, um ihn hervorzuheben.':1,'Alle {n} Namen stehen auf der Karte – hineinzoomen zeigt mehr. Tippe ein Gebiet an, um es hervorzuheben.':1})])keys.add(k);
  return keys;
}

describe('dictionary',()=>{
  it('has Italian and English for every text in the UI',()=>{
    const missing=[...usedKeys()].filter(k=>!(k in DICT));
    expect(missing).toEqual([]);
  });
  it('keeps the same placeholders in every language',()=>{
    const ph=s=>[...s.matchAll(/\{(\w+)\}/g)].map(m=>m[1]).sort().join();
    const bad=Object.entries(DICT).filter(([k,v])=>v.length!==2||v.some(x=>!x||ph(x)!==ph(k))).map(([k])=>k);
    expect(bad).toEqual([]);
  });
  it('compass letters stay eight directions',()=>{
    for(const l of ['de','it','en'])expect(tr('N,NO,O,SO,S,SW,W,NW',l).split(',')).toHaveLength(8);
  });
});

describe('tr',()=>{
  it('translates and fills placeholders',()=>{
    expect(tr('{n} Gipfel',  'it',{n:5})).toBe('5 cime');
    expect(tr('{n} Gipfel',  'en',{n:5})).toBe('5 peaks');
    expect(tr('{n} Gipfel',  'de',{n:5})).toBe('5 Gipfel');
  });
  it('falls back to German for unknown text',()=>{
    expect(tr('Unbekannter Text','en')).toBe('Unbekannter Text');
  });
});
