/* ---------- Gipfelbuch-Statistik (ohne DOM, testbar) ----------
   entries: [{id, ele, date:'JJJJ-MM-TT'|'' , up?, known?, world?, land?}]   peaks: alle Gipfel [{id, name, ele, t}]   tals: Talnamen */
export function bookStats(entries,peaks,tals,now=new Date()){
  const named=peaks.filter(p=>p.name),done=new Set(entries.map(e=>e.id));
  const years=new Map();
  for(const e of entries){const y=/^\d{4}-/.test(e.date)?e.date.slice(0,4):null;if(y)years.set(y,(years.get(y)||0)+1)}
  const byTal=tals.map((name,t)=>{const all=named.filter(p=>p.t===t);return{t,name,total:all.length,done:all.filter(p=>done.has(p.id)).length}});
  const k3=named.filter(p=>p.ele>=3000);
  const ups=entries.map(e=>e.up).filter(x=>x>0);
  /* wo: Südtiroler Gipfel zusammen, sonst das eingetragene Land; ohne Ort nicht gezählt */
  const lands=new Map();
  for(const e of entries){const k=e.known?'Südtirol':e.world&&String(e.land||'').trim()||null;if(k)lands.set(k,(lands.get(k)||0)+1)}
  return{
    n:entries.length,
    highest:entries.length?Math.max(...entries.map(e=>e.ele||0)):0,
    thisYear:years.get(String(now.getFullYear()))||0,
    up:ups.reduce((a,b)=>a+b,0),upCount:ups.length,
    sumEle:entries.reduce((a,e)=>a+(e.ele||0),0),
    years:[...years].map(([y,n])=>({y:+y,n})).sort((a,b)=>b.y-a.y),
    decades:[...[...years].reduce((m,[y,n])=>{const d=Math.floor(y/10)*10;return m.set(d,(m.get(d)||0)+n)},new Map())].map(([d,n])=>({d,n})).sort((a,b)=>b.d-a.d),
    lands:[...lands].map(([name,n])=>({name,n})).sort((a,b)=>b.n-a.n||a.name.localeCompare(b.name,'de')),
    k3:{done:k3.filter(p=>done.has(p.id)).length,total:k3.length},
    tals:byTal.filter(x=>x.total).sort((a,b)=>b.done/b.total-a.done/a.total||b.done-a.done||a.name.localeCompare(b.name,'de'))
  };
}
