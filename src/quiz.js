import GEO from './data/geo.json';
import {$,esc,fmt} from './util.js';
import {BZB} from './config.js';
import {MUNI,bbox,inRing} from './geo.js';
import {S,ui} from './state.js';
import {map,pname} from './map.js';
import {closeCard,isM,navH,updatePad} from './mobile.js';
import {TRIES,grade,matches,shuffle} from './quizcalc.js';
import {lang,t,tr} from './i18n.js';

/* ---------- Quiz: Gemeinden, Täler und Dreitausender lernen ----------
   Lernen: alle Namen stehen auf der Karte. Finden: Name steht da, auf die Karte tippen.
   Benennen: Gebiet/Gipfel ist markiert, Namen tippen.
   Drei Versuche; Farbe nach Versuch: grün, gelb, orange – aufgelöst rot. */
const CATS={muni:'Gemeinden',tal:'Täler',peak:'Gipfel über 3000 m',lake:'Seen',pass:'Pässe & Jöcher'};
const PTS=['peak','lake','pass'];                         // Kategorien mit Punkten statt Gebieten
const isPt=()=>PTS.includes(Q.cat);
const COL={green:'#2e9d4f',yellow:'#e8c51f',orange:'#ef8a1f',red:'#d42a20',target:'#2b62c9',miss:'#5a1410'};
const HIDE=['peak-sel','peak-dot','peak-label','hut-dot','hut-label','route-case','route-line','route-start','route-label','tal-fill','tal-line','avh','wpeak-dot','wpeak-label'];
const Q={cat:'muni',mode:'learn',deck:[],i:0,wrong:0,over:false,res:new Map(),on:false,timer:0};

/* ---------- Aufgaben ---------- */
function items(cat){
  if(cat==='muni')return MUNI.map((m,i)=>({id:'m'+i,name:m.n,names:[m.n],area:[i]}));
  if(cat==='tal')return GEO.tals.map((n,k)=>({id:'t'+k,name:t(n),names:[n,tr(n,'it'),tr(n,'en')],area:MUNI.flatMap((m,i)=>m.t===k?[i]:[])}));
  if(cat==='lake'||cat==='pass')return(extra?.[cat==='lake'?'lakes':'passes']||[])
    .map((p,k)=>({id:cat+k,name:lang==='it'&&p.it||p.name,names:p.names,pt:k,ll:[p.lon,p.lat],ele:p.ele||0}));
  return S.peaks.filter(p=>p.name&&p.ele>=3000).sort((a,b)=>b.ele-a.ele)
    .map((p,k)=>({id:p.id,name:pname(p),names:[p.name,p.it].filter(Boolean),pt:k,ll:[p.lon,p.lat],ele:p.ele}));
}
/* Beschriftungspunkt eines Gebiets: Rasterpunkt im Gebiet, möglichst weit vom Rand (bei Tälern: nahe der Mitte) */
function labelPoint(idx){
  const polys=idx.flatMap(i=>MUNI[i].g),b=bbox(polys),N=18,c=[];
  for(let a=0.5;a<N;a++)for(let k=0.5;k<N;k++){const x=b[0]+(b[2]-b[0])*a/N,y=b[1]+(b[3]-b[1])*k/N;
    if(polys.some(p=>inRing(x,y,p[0])&&!p.slice(1).some(h=>inRing(x,y,h))))c.push([x,y])}
  if(!c.length)return[(b[0]+b[2])/2,(b[1]+b[3])/2];
  if(idx.length>1){const m=[c.reduce((s,p)=>s+p[0],0)/c.length,c.reduce((s,p)=>s+p[1],0)/c.length];
    return c.reduce((a,p)=>Math.hypot(p[0]-m[0],p[1]-m[1])<Math.hypot(a[0]-m[0],a[1]-m[1])?p:a)}
  const edge=polys.flatMap(p=>p.flat()),ky=1/Math.cos(b[1]*Math.PI/180);
  const room=([x,y])=>{let d=1e9;for(const[u,v]of edge){const e=(u-x)**2+((v-y)*ky)**2;if(e<d)d=e}return d};
  return c.reduce((a,p)=>room(p)>room(a)?p:a);
}
const lblCache={};
const labels=()=>lblCache[Q.cat+lang]??=all.map(it=>({type:'Feature',properties:{name:it.name},geometry:{type:'Point',coordinates:it.ll||labelPoint(it.area)}}));
/* Seen, Pässe und Jöcher (vorab aus OSM, public/data/quiz.json) – erst laden, wenn gebraucht */
let extra=null,extraP=null;
function loadExtra(){
  extraP??=fetch(import.meta.env.BASE_URL+'data/quiz.json').then(r=>r.ok?r.json():null).catch(()=>null)
    .then(j=>{extra=j;if(!j)extraP=null;                  // Fehler: beim nächsten Kategorie-Wechsel erneut versuchen
      if(Q.on&&(Q.cat==='lake'||Q.cat==='pass'))j?start():render()});
}
let all=[];                                                // alle Aufgaben der Kategorie (für Karte und Treffer)
const cur=()=>Q.deck[Q.i];
const fids=it=>it.area||[it.pt];
const src=()=>isPt()?'quiz-pt':'quiz-area';

/* ---------- Karte ---------- */
function layers(){
  if(map.getSource('quiz-area'))return;
  map.addSource('quiz-area',{type:'geojson',data:{type:'FeatureCollection',features:MUNI.map((m,i)=>({type:'Feature',id:i,properties:{t:m.t},geometry:{type:'MultiPolygon',coordinates:m.g}}))}});
  map.addSource('quiz-pt',{type:'geojson',data:{type:'FeatureCollection',features:[]}});
  map.addSource('quiz-lbl',{type:'geojson',data:{type:'FeatureCollection',features:[]}});
  const st=['coalesce',['feature-state','g'],''];
  const col=['match',st,...Object.entries(COL).flat(),'#ffffff'];
  map.addLayer({id:'quiz-fill',type:'fill',source:'quiz-area',layout:{visibility:'none'},paint:{'fill-color':col,'fill-opacity':['match',st,'',0.06,'target',0.5,'miss',0.5,0.55]}});
  map.addLayer({id:'quiz-line',type:'line',source:'quiz-area',layout:{visibility:'none'},paint:{'line-color':'#ffffff','line-opacity':0.75,'line-width':['match',st,'target',3,1]}});
  map.addLayer({id:'quiz-pt',type:'circle',source:'quiz-pt',layout:{visibility:'none'},paint:{'circle-color':col,'circle-radius':['match',st,'target',10,'',5,7],
    'circle-stroke-color':['match',st,'target','#ffffff','#1d2a24'],'circle-stroke-width':['match',st,'target',3,1.5]}});
  map.addLayer({id:'quiz-lbl',type:'symbol',source:'quiz-lbl',layout:{visibility:'none','text-field':['get','name'],'text-font':['Noto Sans Bold'],
    'text-size':['interpolate',['linear'],['zoom'],8,11,12,14],'text-max-width':8,'text-padding':1,'text-variable-anchor':['top','bottom','left','right'],'text-radial-offset':0.7},
    paint:{'text-color':'#ffffff','text-halo-color':'rgba(0,0,0,.8)','text-halo-width':1.6}});
}
function showLayers(on){
  for(const l of HIDE)if(map.getLayer(l))map.setLayoutProperty(l,'visibility',on?'none':/^hut/.test(l)&&!ui.huts||l==='avh'&&!ui.avh?'none':'visible');
  const v=(l,x)=>map.getLayer(l)&&map.setLayoutProperty(l,'visibility',on&&x?'visible':'none');
  v('quiz-fill',!isPt());v('quiz-line',!isPt());v('quiz-pt',isPt());v('quiz-lbl',Q.mode==='learn');
  if(on&&map.getLayer('quiz-lbl')){
    /* Gebietsnamen mittig ohne Versatz, Gipfelnamen neben dem Punkt */
    map.setLayoutProperty('quiz-lbl','text-radial-offset',isPt()?0.7:0);
    map.setLayoutProperty('quiz-lbl','text-variable-anchor',isPt()?['top','bottom','left','right']:['center']);
    map.getSource('quiz-lbl').setData({type:'FeatureCollection',features:Q.mode==='learn'?labels():[]});
  }
}
const setState=(it,g)=>{for(const id of fids(it))map.setFeatureState({source:src(),id},{g})};
function paintAll(){
  map.removeFeatureState({source:'quiz-area'});map.removeFeatureState({source:'quiz-pt'});
  if(isPt())map.getSource('quiz-pt').setData({type:'FeatureCollection',features:all.map(it=>({type:'Feature',id:it.pt,properties:{},geometry:{type:'Point',coordinates:it.ll}}))});
  for(const it of all){const g=Q.res.get(it.id);if(g)setState(it,g)}
  if(Q.mode==='name'&&cur()&&!Q.over)setState(cur(),'target');
}
/* Kartenrand: Quizleiste oben, Tab-Leiste unten */
function pad(){
  const r=$('#quiz').getBoundingClientRect();
  map.setPadding(isM()?{top:r.bottom+8,bottom:navH()+8,left:8,right:8}:{top:20,bottom:20,left:r.right+20,right:60});
}
function fitAll(){pad();map.fitBounds([[BZB[0],BZB[1]],[BZB[2],BZB[3]]],{padding:10,pitch:0,bearing:0,duration:900})}
function fitItem(it){
  pad();
  if(it.ll){map.flyTo({center:it.ll,zoom:Math.max(map.getZoom(),11),pitch:0,duration:1100});return}
  const b=bbox(it.area.map(i=>MUNI[i].g).flat());map.fitBounds([[b[0],b[1]],[b[2],b[3]]],{padding:40,pitch:0,maxZoom:11.5,duration:1100});
}

/* ---------- Ablauf ---------- */
function start(deck){
  clearTimeout(Q.timer);Q.shown=null;
  if((Q.cat==='lake'||Q.cat==='pass')&&!extra)loadExtra();
  all=items(Q.cat);Q.deck=shuffle(deck||all);Q.i=0;Q.wrong=0;Q.over=false;
  if(!deck)Q.res=new Map();else for(const it of Q.deck)Q.res.delete(it.id);
  if(!map.getSource('quiz-area'))return;
  showLayers(true);paintAll();render();
  if(Q.mode==='name'&&cur())fitItem(cur());else fitAll();
}
function next(){
  clearTimeout(Q.timer);Q.i++;Q.wrong=0;Q.over=false;
  if(Q.mode==='name'&&cur()){setState(cur(),'target');fitItem(cur())}
  else if(Q.zoomed)fitAll();
  Q.zoomed=false;
  render();if(Q.mode==='name')$('#qIn')?.focus({preventScroll:true});
}
function finish(solved){
  const it=cur(),g=grade(Q.wrong,solved);Q.res.set(it.id,g);Q.over=true;setState(it,g);
  if(solved){say(Q.wrong?t('✓ Richtig – im {n}. Versuch.',{n:Q.wrong+1}):t('✓ Richtig!'),g);Q.timer=setTimeout(next,Q.mode==='find'?900:1300)}
  else{say(t('Aufgelöst: {name}',{name:it.name}),'red');if(Q.mode==='find'){fitItem(it);Q.zoomed=true}}
  render(true);
}
function say(text,g){const el=$('#qSay');el.textContent=text;el.dataset.g=g||''}

/* Finden: Treffer auf der Karte auswerten */
function onMapClick(e){
  if(!Q.on||(Q.mode==='find'?Q.over||!cur():Q.mode!=='learn'))return;
  let hit=null;
  if(isPt()){
    let best=isM()?34:24;
    for(const it of all){const p=map.project(it.ll),d=Math.hypot(p.x-e.point.x,p.y-e.point.y);if(d<best){best=d;hit=it}}
    if(!hit){say(t('Tippe auf einen der Punkte.'));return}
  }else{
    const f=map.queryRenderedFeatures(e.point,{layers:['quiz-fill']})[0];if(!f){say(t('Tippe in ein Gebiet in Südtirol.'));return}
    hit=all.find(it=>it.area.includes(f.id));
  }
  if(!hit)return;
  if(Q.mode==='learn'){                                    // Lernen: angetipptes hervorheben und Namen nennen
    if(Q.shown)setState(Q.shown,'');Q.shown=hit;setState(hit,'target');say(hit.name+(hit.ele?` · ${fmt(hit.ele)} m`:''),'learn');return}
  if(hit.id===cur().id||hit.name===cur().name){finish(true);return}
  Q.wrong++;
  if(!Q.res.has(hit.id)){setState(hit,'miss');setTimeout(()=>{if(!Q.res.has(hit.id)&&hit!==cur())setState(hit,'')},900)}
  if(Q.wrong>=TRIES){finish(false);return}
  say(t('✗ Das ist {name}. Noch {n} Versuche.',{name:hit.name,n:TRIES-Q.wrong}),'miss');render(true);
}
/* Benennen: Eingabe prüfen */
function check(){
  const el=$('#qIn');if(!el||Q.over||!cur())return;
  const v=el.value.trim();if(!v)return;
  if(matches(v,cur().names)){finish(true);return}
  Q.wrong++;
  if(Q.wrong>=TRIES){finish(false);return}
  /* Eingabefeld stehen lassen, damit die Tastatur am Handy offen bleibt */
  el.select();say(t('✗ Nicht richtig. Noch {n} Versuche.',{n:TRIES-Q.wrong}),'miss');
  $('#qLeft').textContent=t(TRIES-Q.wrong===1?'noch 1 Versuch · 1 Tippfehler erlaubt':'noch {n} Versuche · 1 Tippfehler erlaubt',{n:TRIES-Q.wrong});
}

/* ---------- Darstellung ---------- */
function render(keepSay){
  const box=$('#qMain'),it=cur(),n=Q.deck.length;
  const cnt=g=>[...Q.res.values()].filter(x=>x===g).length;
  $('#qProg').innerHTML=`<span>${Math.min(Q.i+(Q.over?1:0),n)} / ${n}</span>`+['green','yellow','orange','red'].map(g=>`<span class="qc" style="--c:${COL[g]}" title="${esc(t({green:'1. Versuch',yellow:'2. Versuch',orange:'3. Versuch',red:'aufgelöst'}[g]))}">${cnt(g)}</span>`).join('');
  if(isPt()&&!all.length){box.innerHTML=`<p class="qhint">${t(Q.cat==='peak'||extraP?'Daten werden geladen …':'Daten konnten nicht geladen werden.')}</p>`;return}
  if(!it){
    const miss=Q.deck.filter(x=>Q.res.get(x.id)!=='green');
    box.innerHTML=`<p class="qq"><b>${t('Geschafft!')}</b></p><p class="qhint">${esc(t('{a} von {n} im ersten Versuch richtig.',{a:Q.deck.filter(x=>Q.res.get(x.id)==='green').length,n}))}</p>
      <div class="qbtns"><button id="qAgain" type="button">${t('Nochmal von vorn')}</button>${miss.length?`<button id="qMiss" class="pri" type="button">${esc(t('Fehler üben ({n})',{n:miss.length}))}</button>`:''}</div>`;
    say('');return;
  }
  if(!keepSay)say('');
  if(Q.mode==='learn'){
    $('#qProg').innerHTML='';
    box.innerHTML=`<p class="qhint">${esc(t(isPt()?'Alle {n} Namen stehen auf der Karte – hineinzoomen zeigt mehr. Tippe einen Punkt an, um ihn hervorzuheben.':'Alle {n} Namen stehen auf der Karte – hineinzoomen zeigt mehr. Tippe ein Gebiet an, um es hervorzuheben.',{n:all.length}))}</p>
      <div class="qbtns"><button id="qGo" class="pri" type="button">${t('Quiz starten')}</button></div>`;
    return;
  }
  const left=TRIES-Q.wrong;
  box.innerHTML=Q.mode==='find'
    ?`<p class="qq">${t('Wo liegt')}</p><p class="qname">${esc(it.name)}${it.ele?` <small>${fmt(it.ele)} m</small>`:''}</p>
      <div class="qbtns">${Q.over?`<button id="qNext" class="pri" type="button">${t('Weiter')}</button>`:`<button id="qSkip" type="button">${t('Auflösen')}</button>`}</div>`
    :`<p class="qq">${t(Q.cat==='muni'?'Wie heißt die markierte Gemeinde?':Q.cat==='tal'?'Wie heißt das markierte Tal?':Q.cat==='lake'?'Wie heißt der markierte See?':Q.cat==='pass'?'Wie heißt der markierte Pass bzw. das Joch?':'Wie heißt der markierte Gipfel?')}${it.ele?` <small>${fmt(it.ele)} m</small>`:''}</p>
      ${Q.over?`<p class="qname">${esc(it.name)}</p><div class="qbtns"><button id="qNext" class="pri" type="button">${t('Weiter')}</button></div>`
      :`<form class="qform" id="qForm"><input id="qIn" type="text" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="done" aria-label="${esc(t('Name eingeben'))}" placeholder="${esc(t('Name eingeben'))}"><button type="submit" class="pri">${t('Prüfen')}</button></form>
       <div class="qbtns"><button id="qSkip" type="button">${t('Auflösen')}</button><span class="qhint" id="qLeft">${esc(t(left===1?'noch 1 Versuch · 1 Tippfehler erlaubt':'noch {n} Versuche · 1 Tippfehler erlaubt',{n:left}))}</span></div>`}`;
}

function enter(){
  Q.on=true;closeCard();layers();
  if(!Q.deck.length||!all.length)start();else{showLayers(true);paintAll();render();fitAll()}
}
function leave(){Q.on=false;clearTimeout(Q.timer);showLayers(false);updatePad();map.easeTo({pitch:ui.d3?45:0,duration:600})}

export function init(){
  $('#qCat').innerHTML=Object.entries(CATS).map(([k,v])=>`<option value="${k}">${esc(t(v))}</option>`).join('');
  $('#qCat').onchange=e=>{Q.cat=e.target.value;start()};
  $('#qModes').onclick=e=>{const b=e.target.closest('button[data-m]');if(!b||b.dataset.m===Q.mode)return;Q.mode=b.dataset.m;
    for(const x of $('#qModes').children)x.setAttribute('aria-pressed',x===b);start()};
  $('#quiz').addEventListener('submit',e=>{e.preventDefault();check()});
  $('#quiz').addEventListener('click',e=>{
    const id=e.target.closest('button')?.id;
    if(id==='qNext')next();
    if(id==='qGo')$('#qModes [data-m=find]').click();
    if(id==='qSkip'){Q.wrong=TRIES;finish(false)}
    if(id==='qAgain')start();
    if(id==='qMiss')start(Q.deck.filter(x=>Q.res.get(x.id)!=='green'));
  });
  map.on('click',onMapClick);
  map.on('style.load',()=>{if(Q.on){layers();showLayers(true);paintAll()}});
  addEventListener('gk:peaks',()=>{if(Q.cat==='peak'&&Q.on&&!all.length)start()});
  addEventListener('gk:view',e=>{if(e.detail==='quiz')enter();else if(Q.on)leave()});
  addEventListener('resize',()=>{if(Q.on)pad()});
}
