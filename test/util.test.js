import {describe,expect,it} from 'vitest';
import {fold} from '../src/util.js';

describe('fold',()=>{
  it('ignores case, umlauts, accents and ß',()=>{
    expect(fold('Hochwilde')).toBe('hochwilde');
    expect(fold('Hörtenberg')).toBe('hortenberg');
    expect(fold('Cima Sternai / Hintere Eggenspitze')).toBe('cima sternai / hintere eggenspitze');
    expect(fold('Pizzo Bernina – Piz Bernina Großglockner')).toBe('pizzo bernina – piz bernina grossglockner');
    expect(fold('Ortles Ötztal')).toContain('otztal');
    expect(fold('Grand Combin ÉÈ')).toBe('grand combin ee');
  });
  it('handles empty values',()=>{
    expect(fold(undefined)).toBe('');
    expect(fold(null)).toBe('');
  });
});
