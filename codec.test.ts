import { describe, it, expect } from 'vitest';
import {
  parseIndoorBikeData, parseCpResponse, cpRequestControl, cpStartOrResume, cpStop,
  cpSetTargetPower, cpSetSimulation, FrameError, OP, RESULT,
} from '../../src/services/device/ftms/codec';

const dv = (bytes: number[]) => new DataView(Uint8Array.from(bytes).buffer);
const u16 = (v: number) => [v & 0xff, (v >> 8) & 0xff];
const i16 = (v: number) => u16(v & 0xffff);

describe('FTMS – Indoor Bike Data (uitlezen)', () => {
  it('snelheid, cadans en vermogen uit een volledig frame', () => {
    // vlag: snelheid aanwezig (bit0=0), cadans (bit2), vermogen (bit6)
    const frame = dv([0x44, 0x00, ...u16(3100), ...u16(180), ...i16(250)]);
    expect(parseIndoorBikeData(frame)).toEqual({ speedKmh: 31, cadenceRpm: 90, powerW: 250, heartRateBpm: null });
  });

  it('bit 0 = 1 betekent: geen snelheid in dit frame', () => {
    const frame = dv([0x45, 0x00, ...u16(180), ...i16(120)]); // cadans + vermogen, geen snelheid
    const s = parseIndoorBikeData(frame);
    expect(s.speedKmh).toBeNull();
    expect(s.cadenceRpm).toBe(90);
    expect(s.powerW).toBe(120);
  });

  it('negatief vermogen wordt als sint16 gelezen', () => {
    // vlag 0x40: vermogen aanwezig, snelheid ook (bit0=0), daarom eerst 2 bytes snelheid
    const s = parseIndoorBikeData(dv([0x40, 0x00, ...u16(1000), ...i16(-5)]));
    expect(s.speedKmh).toBe(10);
    expect(s.powerW).toBe(-5);
  });

  it('overslaat velden die er wel bij staan (gemiddelde snelheid, totale afstand) en leest daarna goed verder', () => {
    // vlaggen: bit0=0 (snelheid), bit1 (gem. snelheid), bit4 (afstand uint24), bit6 (vermogen)
    const frame = dv([0x52, 0x00, ...u16(2500), ...u16(2400), 0x10, 0x27, 0x00, ...i16(200)]);
    const s = parseIndoorBikeData(frame);
    expect(s.speedKmh).toBe(25);
    expect(s.powerW).toBe(200);
  });

  it('hartslag uit het frame (bit 9)', () => {
    const frame = dv([0x00, 0x02, ...u16(2000), 142]);
    expect(parseIndoorBikeData(frame).heartRateBpm).toBe(142);
  });

  it('een te korte frame gooit een FrameError (wordt genegeerd, geen crash)', () => {
    expect(() => parseIndoorBikeData(dv([0x44]))).toThrow(FrameError);
    expect(() => parseIndoorBikeData(dv([0x44, 0x00, 0x01]))).toThrow(FrameError);
  });
});

describe('FTMS – Control Point-opdrachten (bytes)', () => {
  it('request control = [0x00]', () => expect([...cpRequestControl()]).toEqual([OP.requestControl]));
  it('start = [0x07]', () => expect([...cpStartOrResume()]).toEqual([0x07]));
  it('stop = [0x08, 0x01] (veilige stand, niet pauze)', () => expect([...cpStop()]).toEqual([0x08, 0x01]));

  it('ERG 250 W = [0x05, 0xFA, 0x00]', () => expect([...cpSetTargetPower(250)]).toEqual([0x05, 0xfa, 0x00]));
  it('ERG: afgerond op hele watt', () => expect([...cpSetTargetPower(250.6)]).toEqual([0x05, 0xfb, 0x00]));
  it('ERG: negatief wordt 0 W', () => expect([...cpSetTargetPower(-40)]).toEqual([0x05, 0x00, 0x00]));
  it('ERG: boven 2000 W wordt 2000 W', () => expect([...cpSetTargetPower(9999)]).toEqual([0x05, 0xd0, 0x07]));
  it('ERG: geen getal gooit een fout', () => expect(() => cpSetTargetPower(NaN)).toThrow(RangeError));

  it('SIM 3,5 % = [0x11, 0,0, 0x5E,0x01, 0x33,0x33] (helling in 0,01 %)', () => {
    expect([...cpSetSimulation(3.5)]).toEqual([0x11, 0, 0, 0x5e, 0x01, 0x33, 0x33]);
  });
  it('SIM -2 % wordt een negatieve sint16 (0xFF38)', () => {
    expect([...cpSetSimulation(-2)]).toEqual([0x11, 0, 0, 0x38, 0xff, 0x33, 0x33]);
  });
  it('SIM: helling wordt begrensd op −20 … +20 %', () => {
    expect([...cpSetSimulation(45)].slice(3, 5)).toEqual([0xd0, 0x07]);   // 2000 = +20 %
    expect([...cpSetSimulation(-45)].slice(3, 5)).toEqual([0x30, 0xf8]);  // -2000 = -20 %
  });
});

describe('FTMS – Control Point-antwoorden', () => {
  it('leest een succesvol antwoord', () => {
    expect(parseCpResponse(dv([0x80, 0x05, RESULT.success]))).toEqual({ requestOpcode: 0x05, result: 0x01 });
  });
  it('leest een geweigerd antwoord (control niet toegestaan)', () => {
    expect(parseCpResponse(dv([0x80, 0x00, RESULT.controlNotPermitted]))?.result).toBe(0x05);
  });
  it('negeert alles wat geen antwoord is', () => {
    expect(parseCpResponse(dv([0x05, 0x01]))).toBeNull();
    expect(parseCpResponse(dv([0x80, 0x00]))).toBeNull();
  });
});
