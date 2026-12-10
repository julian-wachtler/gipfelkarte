import {describe,expect,it} from 'vitest';
import {bookStats} from '../src/bookstats.js';

const peaks=[
  {id:'a',name:'Ortler',ele:3905,t:0},{id:'b',name:'Hirzer',ele:2781,t:1},{id:'c',name:'Ifinger',ele:2581,t:1},
  {id:'d',name:'Similaun',ele:3599,t:0},{id:'e',name:'',ele:3100,t:0}];
const tals=['Vinschgau','Meran'];

describe('bookStats',()=>{
  const s=bookStats([{id:'a',ele:3905,date:'2026-07-01',up:1900},{id:'b',ele:2781,date:'2025-06-02'},{id:'c',ele:2581,date:'2026-01-03',up:700},{id:'x',ele:1200,date:''}],
    peaks,tals,new Date(2026,11,9));
  it('counts climbs, highest and this year',()=>{
    expect(s.n).toBe(4);expect(s.highest).toBe(3905);expect(s.thisYear).toBe(2);
  });
  it('sums known ascents only',()=>{expect(s.up).toBe(2600);expect(s.upCount).toBe(2)});
  it('groups by year, newest first, skipping entries without date',()=>{expect(s.years).toEqual([{y:2026,n:2},{y:2025,n:1}])});
  it('counts named 3000ers only',()=>{expect(s.k3).toEqual({done:1,total:2})});
  it('reports progress per valley sorted by share',()=>{
    expect(s.tals).toEqual([{t:1,name:'Meran',total:2,done:2},{t:0,name:'Vinschgau',total:2,done:1}]);
  });
  it('handles an empty book',()=>{
    const e=bookStats([],peaks,tals);
    expect(e).toMatchObject({n:0,highest:0,thisYear:0,up:0,years:[]});
  });
  it('adds up summit heights and groups years into decades',()=>{
    expect(s.sumEle).toBe(3905+2781+2581+1200);
    expect(s.decades).toEqual([{d:2020,n:3}]);
    const o=bookStats([{id:'a',ele:3905,date:'1968-08-01'},{id:'b',ele:2781,date:'1961-07-02'},{id:'c',ele:2581,date:'1975-01-03'}],peaks,tals);
    expect(o.decades).toEqual([{d:1970,n:1},{d:1960,n:2}]);
  });
  it('counts peaks per country, South Tyrol together',()=>{
    const o=bookStats([{id:'a',ele:3905,known:true},{id:'b',ele:2781,known:true},{id:'p',ele:6768,world:true,land:'Peru'},
      {id:'g',ele:3798,world:true,land:'Österreich'},{id:'k',ele:3770,world:true,land:' Österreich '},{id:'z',ele:900,world:true,land:''},{id:'old',ele:1000}],peaks,tals);
    expect(o.lands).toEqual([{name:'Österreich',n:2},{name:'Südtirol',n:2},{name:'Peru',n:1}]);
  });
});
