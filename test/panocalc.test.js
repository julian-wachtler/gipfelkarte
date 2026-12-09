import {describe,expect,it} from 'vitest';
import {STEPS,angleTo,horizonBands,placeLabels,visiblePeaks} from '../src/panocalc.js';

const O={lon:11,lat:46.5,h:2000};
const kx=111320*Math.cos(46.5*Math.PI/180),ky=110540;
const at=(dE,dN)=>({lon:O.lon+dE/kx,lat:O.lat+dN/ky});      // Meter Ost/Nord → Koordinaten
const flat=()=>0;
/* Mauer 3 km nördlich (2,5–3,5 km), 2600 m hoch, 2 km breit */
const wall=(lon,lat)=>{const n=(lat-O.lat)*ky,e=(lon-O.lon)*kx;return n>2500&&n<3500&&Math.abs(e)<1000?2600:0};

describe('angleTo',()=>{
  it('is 45° for equal distance and height difference nearby',()=>{expect(angleTo(100,100)).toBeCloseTo(45,1)});
  it('drops with earth curvature',()=>{expect(angleTo(50000,0)).toBeLessThan(0)});
});

describe('horizonBands',()=>{
  it('returns one array per band with cumulative maxima',()=>{
    const b=horizonBands(O,wall,{bands:[2000,5000,10000]});
    expect(b).toHaveLength(3);expect(b[0]).toHaveLength(STEPS);
    const north=0;
    expect(b[0][north]).toBeLessThan(0);                       // Mauer noch nicht erreicht
    expect(b[1][north]).toBeGreaterThan(5);                    // Mauer: ~600 m auf ~3 km
    expect(b[2][north]).toBeCloseTo(b[1][north],5);
    expect(b[1][360]).toBeLessThan(0);                          // Süden frei
  });
});

describe('visiblePeaks',()=>{
  const peaks=[
    {name:'hinter Mauer',ele:2700,...at(0,8000)},
    {name:'frei im Süden',ele:2500,...at(0,-8000)},
    {name:'zu nah',ele:2100,...at(0,100)},
    {name:'zu fern',ele:3000,...at(0,-90000)},
  ];
  it('hides peaks behind terrain and ignores very near or far ones',()=>{
    const v=visiblePeaks(O,peaks,wall).map(x=>x.p.name);
    expect(v).toEqual(['frei im Süden']);
  });
  it('sees all peaks in range on flat ground',()=>{
    const v=visiblePeaks(O,peaks,flat).map(x=>x.p.name).sort();
    expect(v).toEqual(['frei im Süden','hinter Mauer']);
  });
  it('reports azimuth',()=>{
    const v=visiblePeaks(O,peaks,flat);
    expect(v.find(x=>x.p.name==='frei im Süden').az).toBeCloseTo(180,3);
    expect(v.find(x=>x.p.name==='hinter Mauer').az).toBeCloseTo(0,3);
  });
});

describe('placeLabels',()=>{
  it('skips labels too close to an already placed one',()=>{
    const r=placeLabels([{az:10},{az:10.5},{az:20}],a=>a*10,16);
    expect(r.map(l=>l.az)).toEqual([10,20]);
  });
});
