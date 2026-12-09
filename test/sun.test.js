import {describe,expect,it} from 'vitest';
import {dayLength,hhmm,horizon,sunTimes} from '../src/sun.js';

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
