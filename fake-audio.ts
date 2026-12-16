// Nep-AudioContext voor tests. Registreert nodes en parameters; speelt niets af.
import type { AudioLike, AudioParamLike, GainLike, OscLike, FilterLike, BufferSrcLike } from '../../src/services/audio/engine';

function param(log: string[], name: string): AudioParamLike {
  // Zoals in de browser: een niet-eindige waarde geeft een fout (TypeError), ook bij directe toekenning.
  let v = 0;
  const check = (x: number) => {
    if (!Number.isFinite(x)) throw new TypeError(`Failed to set the 'value' property on 'AudioParam': The provided float value is non-finite.`);
  };
  const p = {
    get value() { return v; },
    set value(x: number) { check(x); v = x; log.push(`${name}.value`); },
    setValueAtTime: (x: number) => { check(x); v = x; log.push(`${name}.set`); },
    linearRampToValueAtTime: (x: number) => { check(x); v = x; log.push(`${name}.lin`); },
    exponentialRampToValueAtTime: (x: number) => { check(x); v = x; log.push(`${name}.exp`); },
    setTargetAtTime: (x: number) => { check(x); v = x; log.push(`${name}.target`); },
  };
  return p as AudioParamLike;
}

export interface FakeAudio extends AudioLike {
  created: { osc: number; gain: number; filter: number; src: number };
  started: number;
  closed: boolean;
  suspended: boolean;
  time: number;
  log: string[];
  /** Gain-parameters in aanmaakvolgorde (0 = master, 1 = sirene, daarna muziekbus). */
  gainParams: AudioParamLike[];
}

export function fakeAudio(opts: { suspended?: boolean } = {}): FakeAudio {
  const log: string[] = [];
  const ctx: FakeAudio = {
    created: { osc: 0, gain: 0, filter: 0, src: 0 },
    started: 0,
    closed: false,
    suspended: opts.suspended ?? false,
    time: 0,
    log,
    gainParams: [],
    get currentTime() { return ctx.time; },
    sampleRate: 8000,
    get state() { return ctx.suspended ? 'suspended' : 'running'; },
    destination: { connect: () => {} },
    resume: async () => { ctx.suspended = false; },
    close: async () => { ctx.closed = true; },
    createGain: (): GainLike => {
      ctx.created.gain++;
      const gp = param(log, 'gain');
      ctx.gainParams.push(gp);
      return { gain: gp, connect: () => {} };
    },
    createOscillator: (): OscLike => {
      ctx.created.osc++;
      return {
        type: 'sine', frequency: param(log, 'freq'), connect: () => {},
        start: () => { ctx.started++; }, stop: () => {},
      };
    },
    createBiquadFilter: (): FilterLike => {
      ctx.created.filter++;
      return { type: 'lowpass', frequency: param(log, 'filter'), connect: () => {} };
    },
    createBufferSource: (): BufferSrcLike => {
      ctx.created.src++;
      return { buffer: null, connect: () => {}, start: () => {}, stop: () => {} };
    },
    createBuffer: (_c, len) => ({ getChannelData: () => new Float32Array(len) }),
  };
  return ctx;
}
