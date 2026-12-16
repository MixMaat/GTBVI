// FTP-test: pure rekenregels (v1.7.0 ERG-ramp).
import { describe, it, expect } from 'vitest';
import { rampDoel, laatsteVoltooideStap, ftpUitStap, volgendeLaagTijd, cadansStop, wattPerKg, DUUR_S, FTP_MIN, FTP_MAX } from '../../src/games/ftp-test/model';

describe('rampberekening', () => {
  it('start op 100 W en +20 W per 60 s', () => {
    expect(rampDoel(0)).toBe(100);
    expect(rampDoel(59.9)).toBe(100);
    expect(rampDoel(60)).toBe(120);
    expect(rampDoel(120)).toBe(140);
  });
  it('de standaardduur is 1200 s (20 min)', () => {
    expect(DUUR_S).toBe(1200);
  });
});

describe('laatst voltooide rampstap', () => {
  it('nog geen volledige stap → 0 (een lopende stap telt niet)', () => {
    expect(laatsteVoltooideStap(0)).toBe(0);
    expect(laatsteVoltooideStap(59)).toBe(0);
  });
  it('na 60 s is de eerste stap (100 W) voltooid; tijdens stap 2 blijft 100 W de laatste', () => {
    expect(laatsteVoltooideStap(60)).toBe(100);
    expect(laatsteVoltooideStap(119)).toBe(100);
  });
  it('na 120 s is 120 W voltooid', () => {
    expect(laatsteVoltooideStap(120)).toBe(120);
  });
});

describe('FTP-formule en grenzen', () => {
  it('FTP = round(0,75 × laatste stap)', () => {
    expect(ftpUitStap(100)).toBe(75);
    expect(ftpUitStap(120)).toBe(90);
    expect(ftpUitStap(130)).toBe(98);          // 97,5 → afgerond op hele watt
  });
  it('geen stap → geen FTP', () => {
    expect(ftpUitStap(0)).toBeNull();
  });
  it('buiten 50–600 W geen geldige FTP', () => {
    expect(ftpUitStap(60)).toBeNull();        // 45 W < 50
    expect(FTP_MIN).toBe(50);
    expect(FTP_MAX).toBe(600);
    expect(ftpUitStap(900)).toBeNull();       // 675 W > 600
    expect(ftpUitStap(700)).toBe(525);        // binnen de grens
  });
});

describe('cadansstop', () => {
  it('telt niet vóór de eerste 60 seconden', () => {
    expect(volgendeLaagTijd(0, 30, 1, 40)).toBe(0);
  });
  it('telt op bij lage cadans na 60 s', () => {
    expect(volgendeLaagTijd(0, 61, 1, 40)).toBe(1);
  });
  it('herstel van de cadans zet de teller op 0 (vóór de 5 s verstreken zijn)', () => {
    let laag = 0;
    for (let i = 0; i < 3; i++) laag = volgendeLaagTijd(laag, 61 + i, 1, 40);
    laag = volgendeLaagTijd(laag, 64, 1, 80);
    expect(laag).toBe(0);
    expect(cadansStop(laag)).toBe(false);
  });
  it('stopt na 5 s lage cadans na de eerste minuut', () => {
    expect(cadansStop(4.9)).toBe(false);
    expect(cadansStop(5)).toBe(true);
  });
});

describe('W/kg', () => {
  it('ftp / gewicht, op twee decimalen', () => {
    expect(wattPerKg(75, 75)).toBe(1);
    expect(wattPerKg(200, 75)).toBe(2.67);
  });
  it('ongeldig gewicht → 0', () => {
    expect(wattPerKg(200, 0)).toBe(0);
  });
});

import { ftpMuziekIntensiteit } from '../../src/games/ftp-test/model';
describe('muziekintensiteit FTP-test (v1: MI = .5·cf + .5·pf)', () => {
  it('stil bij stilstand; vol bij 100 rpm en 1,2 × FTP', () => {
    expect(ftpMuziekIntensiteit(0, 0, 200)).toBe(0);
    expect(ftpMuziekIntensiteit(240, 100, 200)).toBeCloseTo(1, 9);
  });
  it('halve bijdrage per factor, begrensd op 1', () => {
    expect(ftpMuziekIntensiteit(0, 50, 200)).toBeCloseTo(0.25, 9);
    expect(ftpMuziekIntensiteit(9999, 999, 200)).toBe(1);
  });
});
