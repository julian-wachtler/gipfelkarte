import {describe,expect,it} from 'vitest';
import {dist,grade,matches,norm,shuffle} from '../src/quizcalc.js';

describe('grade',()=>{
  it('colours by the number of wrong tries',()=>{
    expect(grade(0,true)).toBe('green');
    expect(grade(1,true)).toBe('yellow');
    expect(grade(2,true)).toBe('orange');
    expect(grade(3,false)).toBe('red');
    expect(grade(0,false)).toBe('red');
  });
});

describe('matches',()=>{
  it('accepts exact names regardless of case and spacing',()=>{
    expect(matches('  ortler ',['Ortler'])).toBe(true);
    expect(matches('st. leonhard in passeier',['St. Leonhard in Passeier'])).toBe(true);
  });
  it('tolerates exactly one spelling mistake',()=>{
    expect(matches('Ortlr',['Ortler'])).toBe(true);          // ausgelassen
    expect(matches('Orttler',['Ortler'])).toBe(true);        // zu viel
    expect(matches('Ortker',['Ortler'])).toBe(true);         // vertippt
    expect(matches('Otrler',['Ortler'])).toBe(true);         // vertauscht
    expect(matches('Otrlr',['Ortler'])).toBe(false);         // zwei Fehler
  });
  it('accepts any of several names (German or Italian)',()=>{
    expect(matches('Ortles',['Ortler','Ortles'])).toBe(true);
    expect(matches('Weißkugel',['Weisskugel'])).toBe(true);
    expect(matches('Hoch-Wilde',['Hochwilde'])).toBe(true);  // Bindestrich → Leerzeichen = ein Fehler
  });
  it('rejects empty input',()=>{expect(matches('',['A'])).toBe(false)});
});

describe('helpers',()=>{
  it('dist counts edits',()=>{expect(dist('abc','abc')).toBe(0);expect(dist('abc','acb')).toBe(1);expect(dist('','ab')).toBe(2)});
  it('norm unifies spelling',()=>{expect(norm('Groß–Venediger')).toBe('gross venediger')});
  it('shuffle keeps all items',()=>{const s=shuffle([1,2,3,4,5]);expect([...s].sort()).toEqual([1,2,3,4,5])});
});
