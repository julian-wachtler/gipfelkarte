import {describe,expect,it} from 'vitest';
import {dayLength,hhmm,horizon,lastDays,romeDate,romeNow,sunPos,sunTimes} from '../src/sun.js';

const min=(a,b)=>Math.abs(a-b)/6e4;

describe('sunTimes',()=>{
  it('matches Open-Meteo for the Hirzer area at sea-level horizon (12.12.2026: 07:50–16:26)',()=>{
    // Open-Meteo rechnet ohne Höhenkorrektur und gibt Minuten ohne Sekunden
    const t=sunTimes(new Date(2026,11,12),46.7268,11.2806,0);
    expect(min(t.rise,new Date('2026-12-12T07:50:30+01:00'))).toBeLessThan(3);
    expect(min(t.set,new Date('2026-12-12T16:26:30+01:00'))).toBeLessThan(3);
  });
  it('matches Open-Meteo archive for Bozen in summer (21.6.2025: 05:21–21:11 MESZ)',()=>{
    const t=sunTimes(new Date(2025,5,21),46.4983,11.3548,0);
    expect(min(t.rise,new Date('2025-06-21T05:21:30+02:00'))).toBeLessThan(3);
    expect(min(t.set,new Date('2025-06-21T21:11:30+02:00'))).toBeLessThan(3);
  });
  it('makes the day longer on a summit',()=>{
    const lo=sunTimes(new Date(2026,11,12),46.73,11.28,0),hi=sunTimes(new Date(2026,11,12),46.73,11.28,2781);
    expect(hi.rise<lo.rise).toBe(true);expect(hi.set>lo.set).toBe(true);
    expect(dayLength(hi)-dayLength(lo)).toBeGreaterThan(0.2);
  });
  it('returns null in polar night',()=>{expect(sunTimes(new Date(2026,11,21),80,10).rise).toBeNull()});
});

describe('helpers',()=>{
  it('horizon dip grows with height',()=>{expect(horizon(0)).toBeCloseTo(-0.833,3);expect(horizon(3000)).toBeLessThan(-2.6)});
  it('formats in Italian local time',()=>{expect(hhmm(new Date('2026-12-12T06:50:00Z'))).toBe('07:50');expect(hhmm(null)).toBe('–')});
});

describe('sunPos',()=>{
  it('stands due south and ~67° high at solar noon in Bozen on 21 June',()=>{
    const s=sunTimes(new Date(2025,5,21),46.4983,11.3548,0),p=sunPos(s.noon,46.4983,11.3548);
    expect(p.az).toBeGreaterThan(178);expect(p.az).toBeLessThan(182);
    expect(p.alt).toBeGreaterThan(66.5);expect(p.alt).toBeLessThan(67.5);
  });
  it('is near the horizon in the east-southeast at sunrise in December',()=>{
    const s=sunTimes(new Date(2026,11,12),46.73,11.28,0),p=sunPos(s.rise,46.73,11.28);
    expect(Math.abs(p.alt)).toBeLessThan(0.6);
    expect(p.az).toBeGreaterThan(120);expect(p.az).toBeLessThan(130);
  });
});

describe('romeDate',()=>{
  it('uses CET in winter and CEST in summer',()=>{
    expect(romeDate('2026-12-12',9*60+30).toISOString()).toBe('2026-12-12T08:30:00.000Z');
    expect(romeDate('2026-07-01',9*60+30).toISOString()).toBe('2026-07-01T07:30:00.000Z');
  });
  it('handles the day the clocks change',()=>{
    expect(romeDate('2026-03-29',12*60).toISOString()).toBe('2026-03-29T10:00:00.000Z');
    expect(romeDate('2026-10-25',12*60).toISOString()).toBe('2026-10-25T11:00:00.000Z');
  });
  it('round-trips with romeNow',()=>{
    const d=romeDate('2026-08-15',17*60+5);expect(romeNow(d)).toEqual({iso:'2026-08-15',min:17*60+5});
  });
});

describe('lastDays',()=>{
  it('counts back across month and year ends',()=>{
    expect(lastDays('2027-01-02',4)).toEqual(['2027-01-02','2027-01-01','2026-12-31','2026-12-30']);
    expect(lastDays('2028-03-01',2)).toEqual(['2028-03-01','2028-02-29']);
  });
});
