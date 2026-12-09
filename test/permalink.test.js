import {describe,expect,it} from 'vitest';
import {buildHash,parseHash,peakUrl} from '../src/permalink.js';

describe('permalink',()=>{
  it('parses and builds hashes symmetrically',()=>{
    expect(parseHash('#g=n123&t=a%20b')).toEqual({g:'n123',t:'a b'});
    expect(buildHash({g:'f-Schlern (Petz)'})).toBe('#g=f-Schlern%20(Petz)');
    expect(parseHash(buildHash({g:'f-Schlern (Petz)'}))).toEqual({g:'f-Schlern (Petz)'});
  });
  it('handles empty input',()=>{
    expect(parseHash('')).toEqual({});
    expect(parseHash('#')).toEqual({});
    expect(buildHash({g:null})).toBe('');
  });
  it('builds a peak link and drops an old hash',()=>{
    expect(peakUrl('https://x.io/gipfelkarte/#g=old','n5')).toBe('https://x.io/gipfelkarte/#g=n5');
  });
});
