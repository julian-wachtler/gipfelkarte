import {describe,expect,it} from 'vitest';
import {compactRoute,makeTour,sameRoute,sections} from '../src/tourdata.js';

const now=new Date(2026,11,9,10);
const T=(id,date,created=0)=>({id,date,created});

describe('makeTour',()=>{
  it('copies what is needed to show the tour without loaded peak data',()=>{
    const t=makeTour({id:'n1',name:'Hirzer',ele:2781,lat:46.7,lon:11.2,extra:1},5);
    expect(t).toMatchObject({pid:'n1',name:'Hirzer',ele:2781,lat:46.7,lon:11.2,date:'',note:'',route:null,created:5});
    expect(t.id).toMatch(/^t/);
  });
});

describe('sections',()=>{
  it('splits into upcoming, wish list and past and sorts each',()=>{
    const s=sections([T('a','2026-12-20'),T('b',''),T('c','2026-12-09'),T('d','2026-11-01'),T('e','',9),T('f','2026-12-01')],now);
    expect(s.up.map(t=>t.id)).toEqual(['c','a']);          // heute zählt als demnächst
    expect(s.wish.map(t=>t.id)).toEqual(['e','b']);
    expect(s.past.map(t=>t.id)).toEqual(['f','d']);
  });
});

describe('compactRoute',()=>{
  const r={letter:'A',col:'#d42a20',from:'Parkplatz',t:2.51,up:1200.4,dn:3.2,km:4.2,diff:2,refs:['4'],startEle:1580,
    coords:[[11.123456789,46.987654321]],prof:[[0.4,1580.6]],edges:new Set([1]),s:{}};
  it('rounds coordinates and drops graph internals',()=>{
    const c=compactRoute(r);
    expect(c.coords).toEqual([[11.12346,46.98765]]);
    expect(c.prof).toEqual([[0,1581]]);
    expect(c.up).toBe(1200);
    expect(c).not.toHaveProperty('edges');expect(c).not.toHaveProperty('s');
    expect(JSON.parse(JSON.stringify(c))).toEqual(c);
  });
  it('recognises the same route',()=>{
    expect(sameRoute(compactRoute(r),compactRoute(r))).toBe(true);
    expect(sameRoute(compactRoute(r),{...compactRoute(r),from:'x'})).toBe(false);
    expect(sameRoute(null,compactRoute(r))).toBe(false);
  });
});
