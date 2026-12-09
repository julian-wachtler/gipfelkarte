import {describe,expect,it} from 'vitest';
import A from './fixtures/archive.json';
import {climate,daysUntil,mode,pickDay,verdict,wmo} from '../src/weather.js';

const now=new Date(2026,11,9,23,30);   // 9.12.2026 spät abends, lokale Zeit

describe('daysUntil / mode',()=>{
  it('counts calendar days independent of the time of day',()=>{
    expect(daysUntil('2026-12-09',now)).toBe(0);
    expect(daysUntil('2026-12-10',now)).toBe(1);
    expect(daysUntil('2026-12-08',now)).toBe(-1);
    expect(daysUntil('2027-01-01',now)).toBe(23);
  });
  it('picks forecast up to 15 days ahead, climate after, past before',()=>{
    expect(mode('2026-12-09',now)).toBe('forecast');
    expect(mode('2026-12-24',now)).toBe('forecast');
    expect(mode('2026-12-25',now)).toBe('climate');
    expect(mode('2026-12-01',now)).toBe('past');
    expect(mode('',now)).toBe('none');
  });
});

describe('pickDay',()=>{
  const j={daily:{time:['2026-12-20','2026-12-21'],weather_code:[3,71],temperature_2m_max:[-2,-5],temperature_2m_min:[-8,-10],precipitation_probability_max:[10,80],
    wind_gusts_10m_max:[30,60]},hourly:{time:['2026-12-20T08:00','2026-12-20T09:00','2026-12-20T12:00','2026-12-20T16:00','2026-12-20T17:00'],freezing_level_height:[100,1000,1200,1400,9999]}};
  it('returns the requested day and averages the daytime freezing level',()=>{
    const d=pickDay(j,'2026-12-20');
    expect(d.code).toBe(3);expect(d.tmax).toBe(-2);expect(d.fz).toBe(1200);expect(d.sunrise).toBeNull();
  });
  it('returns null for a day that is not in the response',()=>{expect(pickDay(j,'2026-12-30')).toBeNull()});
});

describe('verdict',()=>{
  it('rates thunderstorms, gusts and rain',()=>{
    expect(verdict({code:1,gust:20,pop:5}).k).toBe('good');
    expect(verdict({code:3,gust:50,pop:10}).k).toBe('meh');
    expect(verdict({code:95,gust:10,pop:10}).k).toBe('bad');
    expect(verdict({code:2,gust:20,pop:75}).k).toBe('bad');
    expect(verdict(null)).toBeNull();
  });
});

describe('climate',()=>{
  it('averages the same calendar window over all years',()=>{
    const c=climate(A,'2026-12-20');
    expect(c.years).toBe(10);
    expect(c.tmax).toBeLessThan(5);expect(c.tmin).toBeLessThan(c.tmax);
    expect(c.wet).toBeGreaterThanOrEqual(0);expect(c.wet).toBeLessThanOrEqual(100);
  });
  it('wraps around the turn of the year',()=>{
    const c=climate(A,'2027-01-01',3),D=A.daily;
    const idx=D.time.map((t,i)=>/-(12-29|12-30|12-31|01-01|01-02|01-03|01-04)$/.test(t)?i:-1).filter(i=>i>=0);
    const exp=idx.reduce((s,i)=>s+D.temperature_2m_max[i],0)/idx.length;
    expect(idx.length).toBe(70);                 // 7 Tage × 10 Jahre
    expect(c.tmax).toBeCloseTo(exp,6);           // Dezember und Januar zusammen, keine Junitage
  });
  it('returns null without data',()=>{expect(climate({daily:{time:[]}},'2026-12-20')).toBeNull()});
});

describe('wmo',()=>{it('names codes',()=>{expect(wmo(0)).toBe('Klar');expect(wmo(73)).toBe('Schnee');expect(wmo(96)).toBe('Gewitter')})});
