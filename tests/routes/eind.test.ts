// Eindblok ritscherm: resttijd en tijdnotatie.
import { describe, it, expect } from 'vitest';
import { formatTijd, resttijdSec } from '../../src/services/routes/eind';

describe('tijdnotatie', () => {
  it('mm:ss en u:mm:ss', () => {
    expect(formatTijd(65)).toBe('1:05');
    expect(formatTijd(3725)).toBe('1:02:05');
    expect(formatTijd(-5)).toBe('0:00');
  });
});

describe('resttijd (alleen met een echte snelheid)', () => {
  it('1 km bij 36 km/u = 100 s', () => {
    expect(resttijdSec(1000, 36)).toBeCloseTo(100, 6);
  });
  it('geen snelheid of stilstand: geen schatting (null)', () => {
    expect(resttijdSec(1000, null)).toBeNull();
    expect(resttijdSec(1000, 0)).toBeNull();
  });
});
