import {describe,expect,it} from 'vitest';
import {gpxName,toGpx} from '../src/gpx.js';

describe('toGpx',()=>{
  const g=toGpx({name:'Hirzer <A>',desc:'1:30 h',coords:[[11.2,46.7],[11.21,46.71]],eles:[1500,2781.44],
    start:{coord:[11.2,46.7],ele:1500,name:'Parkplatz'},peak:{coord:[11.21,46.71],ele:2781,name:'Hirzer'}});
  it('writes a GPX 1.1 track with all points and elevations',()=>{
    expect(g).toContain('<gpx version="1.1"');
    expect(g.match(/<trkpt /g)).toHaveLength(2);
    expect(g).toContain('<trkpt lat="46.700000" lon="11.200000"><ele>1500.0</ele></trkpt>');
    expect(g).toContain('<ele>2781.4</ele>');
  });
  it('adds start and summit waypoints',()=>{
    expect(g.match(/<wpt /g)).toHaveLength(2);
    expect(g).toContain('<name>Parkplatz</name>');
  });
  it('escapes XML in names',()=>{
    expect(g).toContain('Hirzer &lt;A&gt;');
    expect(g).not.toContain('<A>');
  });
  it('omits missing elevations',()=>{
    expect(toGpx({name:'x',coords:[[1,2]]})).toContain('<trkpt lat="2.000000" lon="1.000000"></trkpt>');
  });
});

describe('gpxName',()=>{
  it('builds a safe file name',()=>{
    expect(gpxName('Schlern (Petz) A: ab Seis')).toBe('Schlern_(Petz)_A_ab_Seis.gpx');
    expect(gpxName('')).toBe('route.gpx');
  });
});
