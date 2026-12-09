import {describe,expect,it} from 'vitest';
import {angleDiff,bearing,nearCams} from '../src/webcams.js';

describe('bearing / angleDiff',()=>{
  it('points north, east, south, west',()=>{
    expect(bearing(11,46,11,47)).toBeCloseTo(0,5);
    expect(bearing(11,46,12,46)).toBeCloseTo(90,5);
    expect(bearing(11,47,11,46)).toBeCloseTo(180,5);
    expect(bearing(12,46,11,46)).toBeCloseTo(270,5);
  });
  it('wraps around north',()=>{expect(angleDiff(350,10)).toBe(20);expect(angleDiff(10,350)).toBe(20);expect(angleDiff(0,180)).toBe(180)});
});

describe('nearCams',()=>{
  const peak={lat:46.70,lon:11.25};
  const cams=[
    {id:'near-away',lat:46.69,lon:11.25,dir:180,sector:60},        // 1,1 km südlich, blickt nach Süden (weg)
    {id:'far-looking',lat:46.60,lon:11.25,dir:0,sector:60},       // 11 km südlich, blickt nach Norden (hin)
    {id:'no-dir',lat:46.72,lon:11.25,dir:null,sector:null},     // 2,2 km nördlich
    {id:'too-far',lat:46.20,lon:11.25,dir:0,sector:60},           // 55 km
  ];
  it('ranks cams looking at the peak first, then by distance, within the radius',()=>{
    const r=nearCams(peak,cams);
    expect(r.map(x=>x.cam.id)).toEqual(['far-looking','near-away','no-dir']);
    expect(r[0].looks).toBe(true);expect(r[1].looks).toBe(false);
  });
  it('limits the number of results',()=>{expect(nearCams(peak,cams,{max:1})).toHaveLength(1)});
});
