import {describe,expect,it} from 'vitest';
import {ASPECTS,aspectIdx,bandKey,dangerAt,hits,inBand,realProblems,slopeDeg} from '../src/avalcalc.js';

const ratings=[{mainValue:'low',elevation:{upperBound:'2400'}},{mainValue:'moderate',elevation:{lowerBound:'2400'}}];
const wind={problemType:'wind_slab',elevation:{lowerBound:'2400'},aspects:['NE','NW','W','E','N']};

describe('elevation bands',()=>{
  it('treats the lower bound as inclusive and the upper bound as exclusive',()=>{
    expect(inBand(2400,{lowerBound:'2400'})).toBe(true);
    expect(inBand(2400,{upperBound:'2400'})).toBe(false);
    expect(inBand(1999,{lowerBound:'treeline'})).toBe(false);
    expect(inBand(500,undefined)).toBe(true);
  });
  it('picks the danger level of the matching band',()=>{
    expect(dangerAt(ratings,2000)).toBe(1);
    expect(dangerAt(ratings,3000)).toBe(2);
    expect(dangerAt([],3000)).toBe(null);
  });
  it('writes the band as text',()=>{
    expect(bandKey({lowerBound:'2400'})).toEqual(['über {a} m',{a:2400}]);
    expect(bandKey({upperBound:'treeline'})).toEqual(['unter der Waldgrenze',{}]);
    expect(bandKey({lowerBound:'1800',upperBound:'2600'})).toEqual(['{a}–{b} m',{a:1800,b:2600}]);
    expect(bandKey(undefined)).toEqual(['alle Höhen',{}]);
  });
});

describe('slopes',()=>{
  it('faces downhill',()=>{
    expect(ASPECTS[aspectIdx(0,1)]).toBe('S');     // steigt nach Norden → Südhang
    expect(ASPECTS[aspectIdx(0,-1)]).toBe('N');
    expect(ASPECTS[aspectIdx(1,0)]).toBe('W');
    expect(ASPECTS[aspectIdx(-1,-1)]).toBe('NE');
  });
  it('measures the slope in degrees',()=>{
    expect(slopeDeg(1,0)).toBeCloseTo(45);
    expect(slopeDeg(0,0)).toBe(0);
  });
  it('matches slopes against the problems',()=>{
    expect(hits([wind],2600,ASPECTS.indexOf('N'))).toBe(true);
    expect(hits([wind],2600,ASPECTS.indexOf('S'))).toBe(false);
    expect(hits([wind],2300,ASPECTS.indexOf('N'))).toBe(false);
    expect(hits([{problemType:'wet_snow'}],1000,ASPECTS.indexOf('S'))).toBe(true);
  });
  it('drops "no distinct problem" entries',()=>{
    expect(realProblems([wind,{problemType:'favourable_situation'},{problemType:'something_new'}])).toEqual([wind]);
  });
});
