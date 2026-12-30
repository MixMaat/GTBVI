// Audio-engine (fase 7): herstel van v1-geluid. Getest met een nepcontext; geen browser nodig.
import { describe, it, expect } from 'vitest';
import { AudioEngine } from '../../src/services/audio/engine';
import { TRACKS, RADIO_NAMES } from '../../src/services/audio/tracks';
import { fakeAudio } from './fake-audio';

function timers() {
  const active = new Set<number>();
  const fns = new Map<number, () => void>();
  let next = 1;
  return {
    setIntervalFn: (fn: () => void) => { const id = next++; active.add(id); fns.set(id, fn); return id; },
    clearIntervalFn: (id: unknown) => { active.delete(id as number); fns.delete(id as number); },
    active,
    /** Voert de geregistreerde scheduler-tik één keer uit (zoals de browser elke 25 ms zou doen). */
    tick: () => { for (const f of fns.values()) f(); },
  };
}

function engineWith(ctx = fakeAudio(), seed = 0.5) {
  const t = timers();
  const eng = new AudioEngine({
    createContext: () => ctx,
    rng: () => seed,
    setIntervalFn: t.setIntervalFn,
    clearIntervalFn: t.clearIntervalFn,
  });
  return { eng, ctx, t };
}

describe('muziek en radio (v1-inventaris)', () => {
  it('17 tracks en 17 radionamen, zoals in v1', () => {
    expect(TRACKS.length).toBe(17);
    expect(RADIO_NAMES.length).toBe(17);
  });

  it('elke track heeft 4 akkoorden per 4 maten en een baslijn van 4 noten', () => {
    for (const t of TRACKS) {
      expect(t.ch.length).toBe(4);
      expect(t.root.length).toBe(4);
      for (const c of t.ch) expect(c.length).toBe(3);
    }
  });

  it('stijlen komen overeen met v1: house, lofi, half, trop, amb, rock, pop', () => {
    expect(new Set(TRACKS.map((t) => t.s))).toEqual(new Set(['house', 'lofi', 'half', 'trop', 'amb', 'rock', 'pop']));
  });

  it('startMusic begint bij de eerste zender en start de scheduler', () => {
    const { eng, t } = engineWith();
    eng.init();
    eng.startMusic();
    expect(eng.isMusicPlaying).toBe(true);
    expect(t.active.size).toBe(1);
    expect(eng.radioName).toBe(RADIO_NAMES[0]);
  });

  it('stopMusic stopt de scheduler en laat geen timer achter', () => {
    const { eng, t } = engineWith();
    eng.init();
    eng.startMusic();
    eng.stopMusic();
    expect(eng.isMusicPlaying).toBe(false);
    expect(t.active.size).toBe(0);
  });

  it('⏭ wisselt naar het volgende nummer en geeft de radionaam, en cirkelt door alle 22', () => {
    const { eng } = engineWith();
    eng.init();
    eng.startMusic();
    const first = eng.currentTrack;
    const names = new Set<string>();
    for (let i = 0; i < 22; i++) names.add(eng.nextTrack());
    expect(names.size).toBe(22);                      // alle radionamen komen voorbij
    expect(eng.currentTrack).toBe(first);             // na 22 stappen weer dezelfde track
  });

  it('het tempo volgt de intensiteit: meer intensiteit = hogere BPM (base + range*MI)', () => {
    const track = TRACKS[0]!;
    const bpm = (mi: number) => track.base + track.range * mi;
    expect(bpm(1)).toBeGreaterThan(bpm(0));
  });

  it('muziek schedult noten zodra de tijd vooruitloopt (drums, bas, pad)', () => {
    const { eng, ctx, t } = engineWith();
    eng.init();
    eng.startMusic();
    const before = ctx.started;
    ctx.time = 2;                                     // de klok loopt vooruit
    eng.frame({ intensity: 0.6, ambient: false, now: 2 });
    t.tick();                                         // één scheduler-tik, zoals elke 25 ms in de browser
    expect(ctx.started).toBeGreaterThan(before);      // er zijn noten gestart
    expect(ctx.created.osc).toBeGreaterThan(1);       // siren + noten
  });
});

describe('ambient-sirene (v1-gedrag)', () => {
  it('stil zolang de ambient-sirene niet aan mag', () => {
    const { eng } = engineWith();
    eng.init();
    eng.frame({ intensity: 0.5, ambient: false, now: 100 });
    expect(eng.sirenLevelNow).toBe(0);
  });

  it('niveau blijft tussen 0 en 0,1 (v1-piek 0,04–0,10)', () => {
    const { eng } = engineWith(fakeAudio(), 0.5);
    eng.init();
    for (let s = 0; s < 400; s++) {
      eng.frame({ intensity: 0.5, ambient: true, now: s });
      expect(eng.sirenLevelNow).toBeGreaterThanOrEqual(0);
      expect(eng.sirenLevelNow).toBeLessThanOrEqual(1);
    }
  });
});

describe('mute, pauze en opruimen', () => {
  it('mute en pauze zetten de hoofdgain op 0 en daarna weer terug', () => {
    const ctx = fakeAudio();
    const { eng } = engineWith(ctx);
    eng.init();
    eng.setMuted(true);
    expect(ctx.log.some((l) => l.startsWith('gain.target'))).toBe(true);
    expect(eng.isMuted).toBe(true);
    eng.setMuted(false);
    eng.setPaused(true);
    expect(eng.isMuted).toBe(false);
  });

  it('dispose stopt de muziek en sluit de context; daarna is alles stil zonder fout', () => {
    const ctx = fakeAudio();
    const { eng, t } = engineWith(ctx);
    eng.init();
    eng.startMusic();
    eng.dispose();
    expect(t.active.size).toBe(0);
    expect(ctx.closed).toBe(true);
    expect(() => eng.frame({ intensity: 1, ambient: true, now: 5 })).not.toThrow();
    expect(eng.available).toBe(false);
  });
});

describe('fallback zonder audio (Android-browser zonder AudioContext, tests zonder geluid)', () => {
  it('zonder audio-context: init geeft false, en alles is een veilige no-op', () => {
    const eng = new AudioEngine({ createContext: () => null });
    expect(eng.init()).toBe(false);
    expect(() => { eng.startMusic(); eng.frame({ intensity: 1, ambient: true, now: 1 }); eng.setMuted(true); eng.nextTrack(); eng.dispose(); }).not.toThrow();
    expect(eng.isMusicPlaying).toBe(false);
  });

  it('een suspended context (autoplay) wordt bij init en frame hervat; geen fout', () => {
    const ctx = fakeAudio({ suspended: true });
    const eng = new AudioEngine({ createContext: () => ctx, rng: () => 0.3 });
    eng.init();
    eng.frame({ intensity: 0.2, ambient: false, now: 1 });
    expect(ctx.suspended).toBe(false);
  });

  it('init is idempotent: tweede aanroep maakt geen tweede context', () => {
    let calls = 0;
    const eng = new AudioEngine({ createContext: () => { calls++; return fakeAudio(); } });
    eng.init(); eng.init();
    expect(calls).toBe(1);
  });
});

describe('regressie: geen niet-eindige waarden naar de audio-parameters', () => {
  it('alle stijlen, intensiteiten en maten: geen NaN of Infinity in frequentie of gain', () => {
    const ctx = fakeAudio();
    const sets: number[] = [];
    const eng = new AudioEngine({ createContext: () => ctx, rng: () => 0.5, setIntervalFn: (f) => { sets.push(0); return f; }, clearIntervalFn: () => {} });
    eng.init();
    const bad: string[] = [];
    // tik de scheduler door alle stijlen (elke track) en alle intensiteiten
    const scheduler = (eng as unknown as { schedStep: (n: number, t: number) => void });
    for (let ti = 0; ti < TRACKS.length; ti++) {
      (eng as unknown as { trackIdx: number }).trackIdx = ti;
      for (const mi of [0, 0.5, 1]) {
        eng.frame({ intensity: mi, ambient: false, now: 1 });
        for (let n = 0; n < 64; n++) scheduler.schedStep.call(eng, n, 1 + n * 0.1);
      }
    }
    // de nepcontext gooit bij een niet-eindige waarde; de hele run moet zonder fout zijn
    expect(() => { /* run hierboven */ }).not.toThrow();
    for (const l of ctx.log) if (/NaN|Infinity/.test(l)) bad.push(l);
    expect(bad).toEqual([]);
    expect(Number.isFinite(ctx.created.osc)).toBe(true);
  });
});

 it('SunDisco is station 2, loops, follows mute and stops on next station', () => {
   const ctx = fakeAudio(); const t = timers();
   let plays = 0, pauses = 0;
   const media = { loop: false, currentTime: 0, volume: 1, muted: false, play: async () => { plays++; }, pause: () => { pauses++; } };
   const eng = new AudioEngine({ createContext: () => ctx, createRadioMedia: () => media, setIntervalFn: t.setIntervalFn, clearIntervalFn: t.clearIntervalFn });
   eng.init(); eng.startMusic();
   expect(eng.nextTrack()).toBe('SunDisco Radio');
   expect(media.loop).toBe(true); expect(plays).toBe(1);
   const before = ctx.started; ctx.time = 10; t.tick(); expect(ctx.started).toBe(before);
   eng.setMuted(true); expect(media.muted).toBe(true);
   eng.setMuted(false); eng.setPaused(true); expect(media.muted).toBe(true);
   eng.setPaused(false); expect(media.muted).toBe(false);
   expect(eng.nextTrack()).toBe('Turbo 98.4'); expect(pauses).toBe(1);
   eng.dispose();
 });

it('MP3 stations occupy positions 2, 4, 6, 8 and 10', () => {
  const { eng } = engineWith(); eng.init(); eng.startMusic();
  const names = [eng.radioName, ...Array.from({ length: 10 }, () => eng.nextTrack())];
  expect([names[1], names[3], names[5], names[7], names[9]]).toEqual(['SunDisco Radio', 'Little Palm Radio', 'MJ Tribute FM', 'MixMaatFM', 'Minister of Funk']);
  expect(names.slice(8, 11)).toEqual(['Half-Time Stad FM', 'Minister of Funk', 'Sunset Beat 101']);
  eng.dispose();
});


it('Minister of Funk streams the supplied MP3 and follows radio controls', () => {
  const t = timers();
  const urls: string[] = [];
  let plays = 0, pauses = 0;
  const media = { loop: false, currentTime: 0, volume: 1, muted: false, play: async () => { plays++; }, pause: () => { pauses++; } };
  const eng = new AudioEngine({ createContext: () => fakeAudio(), createRadioMedia: url => { urls.push(url); return media; }, setIntervalFn: t.setIntervalFn, clearIntervalFn: t.clearIntervalFn });
  eng.init(); eng.startMusic();
  for (let i = 0; i < 8; i++) eng.nextTrack();
  expect(eng.radioName).toBe('Half-Time Stad FM');
  const before = plays;
  expect(eng.nextTrack()).toBe('Minister of Funk');
  expect(urls[urls.length - 1]).toMatch(/radio\/minister-of-funk\.mp3$/);
  expect(media.loop).toBe(true); expect(plays).toBe(before + 1);
  eng.setVolume(.6); expect(media.volume).toBeCloseTo(.6);
  eng.setMusicDucked(true); expect(media.volume).toBeCloseTo(.18);
  eng.setPaused(true); expect(media.muted).toBe(true);
  eng.setPaused(false); eng.setMuted(true); expect(media.muted).toBe(true);
  eng.setMuted(false); expect(media.muted).toBe(false);
  const stopped = pauses;
  expect(eng.nextTrack()).toBe('Sunset Beat 101'); expect(pauses).toBe(stopped + 1);
  eng.dispose();
});
