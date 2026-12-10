import {describe,expect,it} from 'vitest';
import {SHADE_A,lightAt,shadeAlpha,sunSpans,sunVec} from '../src/shadecalc.js';

const MPP=30;
const flat=()=>1000;
/* Mauer 2 km südlich des Punkts (x 0, y 0), 600 m höher, quer über das ganze Raster */
const wall=(x,y)=>y*MPP>1900&&y*MPP<2100?1600:1000;
/* Hang: steigt nach Norden an (Südhang), 30° */
const southSlope=(x,y)=>1000-y*MPP*Math.tan(30*Math.PI/180);

describe('sunVec',()=>{
  it('points south (+y in the raster) at azimuth 180°',()=>{
    const s=sunVec(180,30);expect(s.dx).toBeCloseTo(0,6);expect(s.dy).toBeCloseTo(1,6);expect(s.z).toBeCloseTo(0.5,6);
  });
});

describe('lightAt',()=>{
  it('is the sine of the sun height on flat ground',()=>{
    expect(lightAt(flat,0,0,MPP,sunVec(180,30),{hmax:1000})).toBeCloseTo(0.5,3);
  });
  it('is dark when the sun is below the horizon',()=>{
    expect(lightAt(flat,0,0,MPP,sunVec(180,-1))).toBe(0);
  });
  it('lies in the shadow of a wall in front of the low sun',()=>{
    /* Mauer 600 m höher in 2 km: verdeckt Sonne unter ~16,7° */
    expect(lightAt(wall,0,0,MPP,sunVec(180,10),{hmax:1600})).toBe(0);
    expect(lightAt(wall,0,0,MPP,sunVec(180,25),{hmax:1600})).toBeGreaterThan(0);
  });
  it('ignores the wall when the sun shines from the other side',()=>{
    expect(lightAt(wall,0,0,MPP,sunVec(0,10),{hmax:1600})).toBeGreaterThan(0);
  });
  it('lights a south slope more than flat ground and keeps a north-facing view dark',()=>{
    const s=sunVec(180,30);
    expect(lightAt(southSlope,0,0,MPP,s,{hmax:3000})).toBeGreaterThan(0.8);
    const north=(x,y)=>1000+y*MPP*Math.tan(70*Math.PI/180);   // steiler Nordhang, Sonne 30° hoch im Süden
    expect(lightAt(north,0,0,MPP,s,{hmax:9e9})).toBe(0);
  });
  it('returns null without terrain data',()=>{
    expect(lightAt(()=>null,0,0,MPP,sunVec(180,30))).toBe(null);
  });
});

describe('sunSpans',()=>{
  it('joins neighbouring sunny samples',()=>{
    const s=[0,5,10,15,20,25].map((min,i)=>({min,lit:[false,true,true,false,true,false][i]}));
    expect(sunSpans(s,5)).toEqual([[5,15],[20,25]]);
  });
});

describe('shadeAlpha',()=>{
  it('is full in shadow, clear in good light and nothing without data',()=>{
    expect(shadeAlpha(0)).toBe(SHADE_A);expect(shadeAlpha(0.6)).toBe(0);expect(shadeAlpha(null)).toBe(0);
    expect(shadeAlpha(0.1)).toBeGreaterThan(0);expect(shadeAlpha(0.1)).toBeLessThan(SHADE_A);
  });
});
