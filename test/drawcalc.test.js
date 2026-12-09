import {describe,expect,it} from 'vitest';
import {din,shortest,trackStats} from '../src/drawcalc.js';

/* kleines Netz: a–b–c flach, a–d–c über einen 300-m-Buckel */
function net(){
  const n=(id,lon,ele)=>({id,lon,lat:46.5,ele,adj:[]});
  const a=n('a',11.000,1000),b=n('b',11.010,1000),c=n('c',11.020,1000),d=n('d',11.010,1300),e=n('e',11.5,1000);
  const link=(x,y)=>{const w={len:Math.abs(y.lon-x.lon)*76600};x.adj.push([y,w]);y.adj.push([x,w])};
  link(a,b);link(b,c);link(a,d);link(d,c);
  return{a,b,c,d,e};
}

describe('din',()=>{
  it('adds half of the smaller part to the larger one',()=>{
    expect(din(4000,0,0)).toBe(1);
    expect(din(4000,300,0)).toBe(1.5);
  });
});

describe('shortest',()=>{
  it('prefers the flat way over the hump',()=>{
    const{a,b,c}=net();
    expect(shortest(a,c).map(x=>x.id)).toEqual(['a','b','c']);
    expect(shortest(a,b).map(x=>x.id)).toEqual(['a','b']);
  });
  it('returns null when the goal is not connected',()=>{
    const{a,e}=net();
    expect(shortest(a,e)).toBe(null);
  });
  it('handles start equals goal',()=>{
    const{a}=net();
    expect(shortest(a,a)).toEqual([a]);
  });
});

describe('trackStats',()=>{
  it('sums length, climb and descent and ignores small wobbles',()=>{
    const coords=[[11,46.5],[11.01,46.5],[11.02,46.5],[11.03,46.5]];
    const s=trackStats(coords,[1000,1005,1300,1200]);
    expect(s.up).toBe(300);
    expect(s.dn).toBe(100);
    expect(s.len).toBeGreaterThan(2290);expect(s.len).toBeLessThan(2310);
    expect(s.prof).toHaveLength(4);
    expect(s.t).toBeCloseTo(din(s.len,300,100));
  });
  it('copes with an empty track',()=>{
    expect(trackStats([],[])).toMatchObject({len:0,up:0,dn:0,prof:[]});
  });
});
