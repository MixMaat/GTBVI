import type { GameCue } from './game-cues';
// Audio-engine: herstelt het geluid van Free Ride uit GTBVI v1.7.0.
// Procedurele muziek (house, lofi, half, trop, amb, rock, pop), drums, ambient-sirene en radiowissel.
// Een één-op-één vertaling van de v1-functies (kick, hat, clap, gtr, bass, pad, lead, schedStep, ambientLevel).
// Geen Bluetooth, geen DOM-afhankelijkheden (behalve de radio-naam die de shell toont).
import { TRACKS, RADIO_NAMES, type Track } from './tracks';

/** Het deel van de Web Audio API dat we gebruiken. Injecteerbaar, zodat tests geen browser nodig hebben. */
export interface AudioParamLike {
  value: number;
  setValueAtTime(v: number, t: number): void;
  linearRampToValueAtTime(v: number, t: number): void;
  exponentialRampToValueAtTime(v: number, t: number): void;
  setTargetAtTime(v: number, t: number, tc: number): void;
}
export interface NodeLike { connect(n: NodeLike): void }
export interface GainLike extends NodeLike { gain: AudioParamLike }
export interface OscLike extends NodeLike { type: string; frequency: AudioParamLike; start(t?: number): void; stop(t?: number): void }
export interface FilterLike extends NodeLike { type: string; frequency: AudioParamLike }
export interface BufferSrcLike extends NodeLike { buffer: unknown; start(t?: number, off?: number): void; stop(t?: number): void }
export interface AudioLike {
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly state: string;
  readonly destination: NodeLike;
  resume(): Promise<void>;
  close?(): Promise<void>;
  createGain(): GainLike;
  createOscillator(): OscLike;
  createBiquadFilter(): FilterLike;
  createBufferSource(): BufferSrcLike;
  decodeAudioData?(data:ArrayBuffer):Promise<unknown>;
  createBuffer(ch: number, len: number, rate: number): { getChannelData(c: number): Float32Array };
}

const MP3_STATIONS: Record<number, { name: string; file: string }> = {
  [-1]: { name: "SunDisco Radio", file: "sundisco.mp3" },
  [-2]: { name: "Little Palm Radio", file: "little-palm.mp3" },
  [-3]: { name: "MJ Tribute FM", file: "mj-tribute.mp3" },
  [-4]: { name: "MixMaatFM", file: "mixmaat.mp3" },
  [-5]: { name: "Minister of Funk", file: "minister-of-funk.mp3" },
};

export interface RadioMedia {
  loop: boolean;
  currentTime: number;
  volume: number;
  muted: boolean;
  play(): Promise<void>;
  pause(): void;
}

export interface EngineOptions {
  readonly createRadioMedia?: (url: string) => RadioMedia;
  readonly createContext?: (() => AudioLike | null) | undefined;
  readonly rng?: () => number;
  readonly setIntervalFn?: (fn: () => void, ms: number) => unknown;
  readonly clearIntervalFn?: (id: unknown) => void;
}

/** Stijl van de ambient-sirene (v1: ambientLevel). Tijd in seconden. */
interface AmbientState { st: 'wait' | 'on'; next: number; t0: number; dur: number; peak: number; lv: number }

export class AudioEngine {
  private ac: AudioLike | null = null;
  private master: GainLike | null = null;
  private music: GainLike | null = null;
  private siren: OscLike | null = null;
  private sirenGain: GainLike | null = null;
  private noiseBuf: unknown = null;
  private timer: unknown = null;
  private nextT = 0;
  private step = 0;
  private trackIdx = 0;
  private radioMedia: RadioMedia | null = null;
  private bustedMedia: RadioMedia | null = null;
  private bustedSource: BufferSrcLike | null = null;
  private bustedBuffer: unknown = null;
  private bustedPreload: HTMLAudioElement | null = null;
  private set: readonly number[] = [];
  private intensity = 0;            // v1: MI
  private muted = false;
  private volume = 0.4;
  private duck = 1;
  private paused = false;
  private amb: AmbientState = { st: 'wait', next: 0, t0: 0, dur: 0, peak: 0, lv: 0 };
  private sirenLevel = 0;          // v1: SIRLVL (0..1), voor visuele/sirene-status
  private readonly rng: () => number;
  private readonly setI: (fn: () => void, ms: number) => unknown;
  private readonly clearI: (id: unknown) => void;

  constructor(private readonly opts: EngineOptions = {}) {
    this.rng = opts.rng ?? Math.random;
    this.setI = opts.setIntervalFn ?? ((fn, ms) => setInterval(fn, ms));
    this.clearI = opts.clearIntervalFn ?? ((id) => clearInterval(id as ReturnType<typeof setInterval>));
  }

  /** Is er een audio-context (en dus geluid)? Zonder context draait alles stil, zonder fout. */
  get available(): boolean { return this.ac !== null; }
  get currentTrack(): Track { return TRACKS[Math.max(0, this.trackIdx)]!; }
  get radioName(): string { return MP3_STATIONS[this.trackIdx]?.name ?? RADIO_NAMES[this.trackIdx] ?? ''; }
  get sirenLevelNow(): number { return this.sirenLevel; }
  get isMusicPlaying(): boolean { return this.timer !== null; }

  /**
   * Maakt de audio-context aan. Moet binnen een gebruikersgebaar (klik) worden aangeroepen, anders
   * blokkeert Chrome de audio (autoplay). Geeft false als er geen audio is; de app werkt dan gewoon door.
   */
  init(): boolean {
    if (this.ac) { if (this.ac.state === 'suspended') void this.ac.resume().catch(() => {}); return true; }
    const ac = this.opts.createContext ? this.opts.createContext() : defaultContext();
    if (!ac) return false;
    this.ac = ac;
    if (ac.state === 'suspended') void ac.resume().catch(() => {});
    this.master = ac.createGain();
    this.master.gain.value = this.volume;                       // v1: M.gain = .4
    this.master.connect(ac.destination);
    // Sirene: triangle-oscillator via een gain, altijd lopend, stil tot er een niveau is
    this.siren = ac.createOscillator();
    this.siren.type = 'triangle';
    this.sirenGain = ac.createGain();
    this.sirenGain.gain.value = 0;
    this.siren.connect(this.sirenGain);
    this.sirenGain.connect(this.master);
    this.siren.start();
    // Ruisbuffer (0,5 s), voor drums (v1: NZ)
    const buf = ac.createBuffer(1, Math.round(ac.sampleRate * 0.5), ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = this.rng() * 2 - 1;
    this.noiseBuf = buf;
    if (!this.opts.createContext && !this.opts.createRadioMedia) {
      const url=`${import.meta.env.BASE_URL}assets/audio/busted.mp3`;
      if(ac.decodeAudioData && typeof fetch==='function') {
        void fetch(url).then(res=>{if(!res.ok)throw Error('audio');return res.arrayBuffer();})
          .then(data=>ac.decodeAudioData!(data)).then(buffer=>{if(this.ac===ac)this.bustedBuffer=buffer;}).catch(()=>{});
      }
      if(typeof Audio!=='undefined')try{this.bustedPreload=new Audio(url);this.bustedPreload.preload='auto';}catch{/* optional */}
    }
    return true;
  }

  /** Start de muziek voor Free Ride: alle tracks, één willekeurig gekozen (v1: musicStart + pickTrack). */
  startMusic(): void {
    this.stopBusted();
    if (!this.ac || this.timer !== null) return;
    this.set = [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, ...TRACKS.slice(5).map((_, i) => i + 5)];
    if (this.trackIdx < 0) this.startRadioMedia();
    if (this.music) this.music.gain.value = this.duck;
    this.nextT = this.ac.currentTime + 0.1;
    this.step = 0;
    this.timer = this.setI(() => this.tick(), 25);       // v1: musicTick elke 25 ms
  }

  stopMusic(): void {
    if (this.timer !== null) this.clearI(this.timer);
    this.timer = null;
    this.stopRadioMedia();
    if (this.music) this.music.gain.value = 0;
  }

  /** Cinematic loss: cut music and sirens, play the supplied one-shot effect. */
  playBusted(): void {
    this.stopMusic();
    this.stopBusted();
    if(this.ac) this.sirenGain?.gain.setTargetAtTime(0,this.ac.currentTime,.015);
    this.sirenLevel=0;
    if(this.ac&&this.master&&this.bustedBuffer){
      try{const source=this.ac.createBufferSource();source.buffer=this.bustedBuffer;source.connect(this.master);source.start();this.bustedSource=source;return;}catch{/* HTML media fallback */}
    }
    try {
      const url=`${import.meta.env.BASE_URL}assets/audio/busted.mp3`;
      const media=this.opts.createRadioMedia?this.opts.createRadioMedia(url):this.opts.createContext?null:(this.bustedPreload??new Audio(url));
      if(!media)return;
      this.bustedMedia=media;media.loop=false;media.currentTime=0;this.applyMaster();
      void media.play().catch(()=>{});
    } catch { /* Audio unavailable; visual result still works. */ }
  }
  stopBusted():void {
    if(this.bustedSource){try{this.bustedSource.stop();}catch{/* already ended */}this.bustedSource=null;}
    if(!this.bustedMedia)return;
    this.bustedMedia.pause();
    try{this.bustedMedia.currentTime=0;}catch{/* metadata pending */}
    this.bustedMedia=null;
  }

  /** v1 SFX.escape: drie korte triangle-tonen (880, 1100, 1320 Hz), elk 70 ms verschoven. Stil zonder context. */
  playEscape(): void {
    const ac = this.ac, master = this.master;
    if (!ac || !master || this.muted) return;
    [880, 1100, 1320].forEach((f, i) => {
      const start = ac.currentTime + i * 0.07;
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = 'triangle';
      o.frequency.value = f;
      g.gain.value = 0.12;
      o.connect(g);
      g.connect(master);
      o.start(start);
      o.stop(start + 0.15);
    });
  }

  /** Original short arcade cues, using the existing master volume. */
  playGameCue(id: GameCue): void {
    const ac = this.ac, master = this.master;
    if (!ac || !master || this.muted || this.paused) return;
    const tones: Record<GameCue, number[]> = {count:[520],start:[880,1320],win:[660,880,1100],draw:[660,660],loss:[440,330],ramp:[440,660,880],busted:[440,220,110],recover:[440,550]};
    tones[id].forEach((f,i) => {
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i*.12;
      o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(.09,t); g.gain.linearRampToValueAtTime(0,t+.11);
      o.connect(g); g.connect(master); o.start(t); o.stop(t+.12);
    });
  }

  /** Korte, begrensde spelgeluiden; volgen mute en de master-gain. */
  playVluchtEffect(id: string): void {
    const ac = this.ac, master = this.master;
    if (!ac || !master || this.muted) return;
    const tones: Record<string, number[]> = {adrenaline:[440,660,990],rookbom:[180,120,75],wegversperring:[330,330,220],sirene:[650,950,650],escaped:[660,880,1320],busted:[440,220,110]};
    (tones[id] ?? []).forEach((f,i)=>{
      const o=ac.createOscillator(), g=ac.createGain(), start=ac.currentTime+i*.12;
      o.type='triangle'; o.frequency.value=f; g.gain.value=.08;
      o.connect(g); g.connect(master); o.start(start); o.stop(start+.15);
    });
  }

  /** ⏭: volgende nummer binnen de set; geeft de radionaam (v1: nextTrack + showRadio). */
  nextTrack(): string {
    if (this.set.length === 0) return '';
    const i = (this.set.indexOf(this.trackIdx) + 1) % this.set.length;
    this.trackIdx = this.set[i]!;
    if (this.timer !== null && this.ac) {
      if (this.trackIdx < 0) {
        if (this.music) this.music.gain.value = 0;
        this.startRadioMedia();
      } else {
        this.stopRadioMedia();
        if (this.music) this.music.gain.value = this.duck;
        this.nextT = this.ac.currentTime + 0.1;
        this.step = 0;
      }
    }
    return this.radioName;
  }

  get volumeLevel(): number { return this.volume; }
  setVolume(v: number): void { this.volume = Math.max(0, Math.min(1, v)); this.applyMaster(); }
  setMusicDucked(active: boolean): void {
    this.duck = active ? .3 : 1;
    if (this.music && this.timer !== null && this.trackIdx >= 0) this.music.gain.value = this.duck;
    this.applyMaster();
  }
  setMuted(m: boolean): void { this.muted = m; this.applyMaster(); }
  get isMuted(): boolean { return this.muted; }

  /** Gepauzeerd: stil (v1: M.gain = 0 bij S.paused). De muziek loopt door, net als in v1. */
  setPaused(p: boolean): void { this.paused = p; this.applyMaster(); }

  /**
   * Eén audio-frame (elke spellus-tik). `intensity` = v1's MI (0..1) uit het spel. `ambient` = of de
   * achtergrondsirene actief mag zijn (v1: spelend, niet Vluchten). `now` in seconden.
   */
  /**
   * Eén audio-frame. Sirene-prioriteit (zoals v1 audioFrame, regels 607–611), de eerste treffer wint:
   *   1. Vluchten-politie (`chase`): gain .01+.16·s^1,5, niveau s
   *   2. Free Ride-politie (`police` = FR.polNear, > .02): gain .02+.18·s^1,5, niveau s = min(1, polNear)
   *   3. Ambient-sirene (`ambient`): zacht op- en afbouwend, niveau = gain/0,1
   * Toonhoogte: 640 + 260·sin(2π·1,2·t) bij politie, 1,0 Hz bij ambient. `now` in seconden.
   * Gepauzeerd of gedempt: de master-gain staat op 0 (stil), net als in v1.
   */
  frame(p: { intensity: number; ambient: boolean; now: number; police?: number; chase?: number; chaseStars?: number; chaseTime?: number }): void {
    if (!this.ac) { this.sirenLevel = 0; return; }
    if (this.ac.state === 'suspended') void this.ac.resume().catch(() => {});
    this.intensity = Math.min(1, Math.max(0, p.intensity));
    this.applyMaster();
    const now = p.now;
    let g = 0;
    let f = 640;
    const chase = p.chase ?? 0;
    const police = p.police ?? 0;
    if (chase > 0) {
      const sI = Math.min(1, chase);
      this.sirenLevel = sI;
      const stars = Math.max(1, Math.min(6, p.chaseStars ?? 1));
      const on = 4 + stars * 2.5, off = 14 - stars * 1.8;
      const audible = (p.chaseTime ?? now) % (on + off) < on;
      g = audible ? 0.018 + 0.24 * sI : 0;
      this.sirenLevel = audible ? sI : 0;
      const cycle = Math.floor((p.chaseTime ?? now) / (on + off));
      const mode = cycle % 3;
      const rate = (0.65 + stars * 0.25) * (mode === 1 ? 2.2 : mode === 2 ? 1.35 : 1);
      f = 640 + 260 * Math.sin(2 * Math.PI * rate * (p.chaseTime ?? now));
    } else if (police > 0.02) {
      const sI = Math.min(1, police);
      this.sirenLevel = sI;
      g = 0.02 + 0.18 * Math.pow(sI, 1.5);
      f = 640 + 260 * Math.sin(2 * Math.PI * 1.2 * now);
    } else if (p.ambient) {
      g = this.ambientLevel(now);
      this.sirenLevel = Math.min(1, g / 0.1);
      f = 640 + 260 * Math.sin(2 * Math.PI * 1.0 * now);
    } else {
      this.sirenLevel = 0;
    }
    this.siren?.frequency.setTargetAtTime(f, this.ac.currentTime, 0.05);
    this.sirenGain?.gain.setTargetAtTime(g, this.ac.currentTime, 0.1);
  }

  /** Sluit alles af: timers stoppen, context sluiten. Mag altijd worden aangeroepen. */
  dispose(): void {
    this.stopMusic();
    this.stopBusted();
    try { void this.ac?.close?.()?.catch(() => {}); } catch { /* al gesloten */ }
    this.ac = null; this.master = null; this.music = null; this.siren = null; this.sirenGain = null;
    this.noiseBuf = null; this.bustedBuffer=null; this.bustedPreload=null;
    this.radioMedia = null;
    this.sirenLevel = 0;
  }

  // ---------- intern ----------

  private startRadioMedia(): void {
    try {
      this.stopRadioMedia();
      const station = MP3_STATIONS[this.trackIdx];
      if (!station) return;
      const url = `${import.meta.env.BASE_URL}radio/${station.file}`;
      const media = this.opts.createRadioMedia ? this.opts.createRadioMedia(url) : this.opts.createContext ? null : new Audio(url);
      if (!media) return;
      this.radioMedia = media;
      media.loop = true;
      media.volume = this.volume * this.duck;
      media.muted = this.muted || this.paused;
      media.currentTime = 0;
      void media.play().catch(() => {});
    } catch { /* Audio unavailable: the game continues. */ }
  }

  private stopRadioMedia(): void {
    if (!this.radioMedia) return;
    this.radioMedia.pause();
    try { this.radioMedia.currentTime = 0; } catch { /* metadata not loaded */ }
    this.radioMedia = null;
  }

  private applyMaster(): void {
    if (this.bustedMedia) { this.bustedMedia.muted=this.muted||this.paused; this.bustedMedia.volume=this.volume; }
    if (this.radioMedia) { this.radioMedia.muted = this.muted || this.paused; this.radioMedia.volume = this.volume * this.duck; }
    if (!this.master || !this.ac) return;
    const target = this.muted || this.paused ? 0 : this.volume;
    this.master.gain.setTargetAtTime(target, this.ac.currentTime, 0.05);
    // v1: MB (muziekbus) is 1 bij 'warm' en 1 anders; hier vaste 1
  }

  /** v1 ambientLevel: af en toe zacht op- en afbouwen (20–60 s wachten, 6–12 s geluid, peak 0,04–0,10). */
  private ambientLevel(now: number): number {
    const a = this.amb;
    if (a.st === 'wait') {
      if (!a.next) a.next = now + 20 + this.rng() * 40;
      if (now >= a.next) { a.st = 'on'; a.t0 = now; a.dur = 6 + this.rng() * 6; a.peak = 0.04 + this.rng() * 0.06; }
    } else {
      const e = now - a.t0;
      const up = Math.min(1, e / 6);
      const down = Math.max(0, (a.dur - e) / 6);
      a.lv = a.peak * Math.min(up, down);
      if (e >= a.dur) { a.st = 'wait'; a.lv = 0; a.next = now + 60 + this.rng() * 90; }
    }
    return a.st === 'on' ? a.lv : 0;
  }

  private tick(): void {
    if (!this.ac) return;
    if (this.ac.state === 'suspended') void this.ac.resume().catch(() => {});
    if (this.trackIdx < 0) return;
    const bpm = () => this.currentTrack.base + this.currentTrack.range * this.intensity;
    while (this.nextT < this.ac.currentTime + 0.12) {
      this.schedStep(this.step, this.nextT);
      this.nextT += 60 / bpm() / 4;
      this.step++;
    }
  }

  /** v1 schedStep: per stijl een eigen patroon. Ongewijzigd qua volgorde en waarden. */
  private schedStep(n: number, t: number): void {
    const T = this.currentTrack;
    const bar = Math.floor(n / 16) % 4;
    const ch = T.ch[bar]!;
    const I = this.intensity;
    const bpmNow = T.base + T.range * I;
    const root = T.root[bar]!;
    const sty = T.s || 'house';
    if (sty === 'rock') {
      const r = ch[0];
      if (n % 16 === 0 || n % 16 === 10) this.kick(t);
      if (n % 8 === 4) this.clap(t);
      if (I > 0.25 && n % 2 === 0) this.hat(t, 0.04 + 0.04 * I);
      if (n % 4 === 0) this.gtr(t, r, 0.2, 0.08 + 0.08 * I);
      if (n % 4 === 2 && I > 0.5) this.gtr(t, r * 2, 0.1, 0.04 + 0.04 * I);
      if (n % 8 === 6 && I > 0.6) this.lead(t, r * 4, 0.03 + 0.03 * I);
      return;
    }
    if (sty === 'pop') {
      if (n % 4 === 0) this.kick(t);
      if (n % 8 === 4) this.clap(t);
      if (I > 0.2 && n % 2 === 1) this.hat(t, 0.03 + 0.04 * I);
      if (n % 2 === 0) this.bass(t, root, 0.07 + 0.05 * I);
      if (n % 2 === 0 && I > 0.3) this.lead(t, ch[(n >> 1) % 3]! * 2, 0.03 + 0.03 * I);
      if (n % 16 === 0) this.pad(t, ch, (60 / bpmNow) * 4);
      return;
    }
    if (sty === 'amb') {
      if (n % 16 === 0) this.pad(t, ch, 0.05 + 0.03 * I);
      if (n % 8 === 4 && I > 0.3) this.lead(t, ch[(n >> 3) % 3]! * 2, 0.025 + 0.02 * I);
      if (n % 16 === 8) this.bass(t, root, 0.05);
      return;
    }
    if (sty === 'lofi') {
      if (n % 8 === 0) this.kick(t);
      if (n % 16 === 12) this.clap(t);
      if (n % 4 === 2 && I > 0.3) this.hat(t, 0.03);
      if (n % 2 === 0) this.bass(t, root, 0.08 + 0.06 * I);
      if (n % 16 === 0) this.pad(t, ch, (60 / bpmNow) * 4);
      // v1-defect hersteld: (n/4) geeft een half getal -> ongedefinieerde noot (NaN). Afronden naar de bedoelde akkoordnoot.
      if (n % 4 === 2 && I > 0.3) this.lead(t, ch[Math.floor(n / 4) % 3]! * 2, 0.03);
      return;
    }
    if (sty === 'half') {
      if (n % 8 === 0) this.kick(t);
      if (n % 16 === 8) this.clap(t);
      if (n % 2 === 0) this.hat(t, 0.05);
      if (n % 2 === 0) this.bass(t, root * (((n / 2) % 4 === 3) ? 2 : 1), 0.16 + 0.1 * I);
      if (n % 16 === 0) this.pad(t, ch, (60 / bpmNow) * 4);
      if (I > 0.4 && n % 4 === 1) this.lead(t, ch[Math.floor(n / 4) % 3]! * 2, 0.05 + 0.05 * I);
      return;
    }
    if (sty === 'trop') {
      if (n % 4 === 0) this.kick(t);
      if (n % 4 === 2) this.clap(t);
      if (n % 2 === 1) this.hat(t, 0.03);
      if (n % 2 === 0) this.bass(t, root * 2, 0.1 + 0.05 * I);
      if (n % 16 === 0) this.pad(t, ch, (60 / bpmNow) * 4);
      if (n % 4 === 0) this.lead(t, ch[(n / 4) % 3]! * 4, 0.04 + 0.04 * I);
      return;
    }
    // house (standaard)
    if (n % 4 === 0) this.kick(t);
    if (n % 4 === 2) this.hat(t, 0.07);
    if (I > 0.5 && n % 2 === 1) this.hat(t, 0.04);
    if (n % 8 === 4 && I > 0.35) this.clap(t);
    if (n % 2 === 0) this.bass(t, root * (((n / 2) % 4 === 3) ? 2 : 1), 0.12 + 0.1 * I);
    if (n % 16 === 0) this.pad(t, ch, (60 / bpmNow) * 4);
    if (I > 0.35 && n % 2 === 0) this.lead(t, ch[(n / 2) % 3]! * 2, 0.05 + 0.05 * I);
  }

  // ---- instrumenten (v1: kick, hat, clap, gtr, bass, pad, lead) ----
  private kick(t: number): void {
    const ac = this.ac!; const o = ac.createOscillator(); const gn = ac.createGain();
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
    gn.gain.setValueAtTime(0.9, t); gn.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    o.connect(gn); gn.connect(this.mb()); o.start(t); o.stop(t + 0.31);
  }
  private hat(t: number, v: number): void {
    const ac = this.ac!; const s = ac.createBufferSource(); const f = ac.createBiquadFilter(); const gn = ac.createGain();
    s.buffer = this.noiseBuf; f.type = 'highpass'; f.frequency.value = 7000;
    gn.gain.setValueAtTime(v, t); gn.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    s.connect(f); f.connect(gn); gn.connect(this.mb()); s.start(t, this.rng() * 0.3); s.stop(t + 0.06);
  }
  private clap(t: number): void {
    const ac = this.ac!; const s = ac.createBufferSource(); const f = ac.createBiquadFilter(); const gn = ac.createGain();
    s.buffer = this.noiseBuf; f.type = 'bandpass'; f.frequency.value = 1500;
    gn.gain.setValueAtTime(0.25, t); gn.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    s.connect(f); f.connect(gn); gn.connect(this.mb()); s.start(t, this.rng() * 0.3); s.stop(t + 0.16);
  }
  private gtr(t: number, f: number, dur: number, v: number): void {
    const ac = this.ac!;
    for (const ff of [f, f * 1.5]) {
      const o = ac.createOscillator(); const lp = ac.createBiquadFilter(); const gn = ac.createGain();
      o.type = 'sawtooth'; o.frequency.value = ff; lp.type = 'lowpass'; lp.frequency.value = 1400;
      gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(v, t + 0.01); gn.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(lp); lp.connect(gn); gn.connect(this.mb()); o.start(t); o.stop(t + dur + 0.05);
    }
  }
  private bass(t: number, f: number, v: number): void {
    const ac = this.ac!; const o = ac.createOscillator(); const lp = ac.createBiquadFilter(); const gn = ac.createGain();
    o.type = 'sawtooth'; o.frequency.value = f; lp.type = 'lowpass';
    lp.frequency.value = 250 + 900 * this.intensity + 300;               // v1: + min(1.5, P/FTP)*300; P-deel zit in intensiteit
    gn.gain.setValueAtTime(v, t); gn.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    o.connect(lp); lp.connect(gn); gn.connect(this.mb()); o.start(t); o.stop(t + 0.2);
  }
  private pad(t: number, ch: readonly number[], dur: number): void {
    const ac = this.ac!;
    for (const f of ch) {
      const o = ac.createOscillator(); const gn = ac.createGain();
      o.type = 'triangle'; o.frequency.value = f;
      gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(0.035, t + 0.2); gn.gain.linearRampToValueAtTime(0, t + dur);
      o.connect(gn); gn.connect(this.mb()); o.start(t); o.stop(t + dur + 0.05);
    }
  }
  private lead(t: number, f: number, v: number): void {
    const ac = this.ac!; const o = ac.createOscillator(); const gn = ac.createGain();
    o.type = 'square'; o.frequency.value = f;
    gn.gain.setValueAtTime(v, t); gn.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    o.connect(gn); gn.connect(this.mb()); o.start(t); o.stop(t + 0.13);
  }
  /** Muziekbus (v1: mb()), zit tussen de instrumenten en de master. */
  private mb(): GainLike {
    if (!this.music) { this.music = this.ac!.createGain(); this.music.gain.value = this.duck; this.music.connect(this.master!); }
    return this.music;
  }
}

/** Browser-context. Alleen aanwezig in een browser; in tests wordt een nepcontext meegegeven. */
function defaultContext(): AudioLike | null {
  const W = globalThis as unknown as { AudioContext?: new () => AudioLike; webkitAudioContext?: new () => AudioLike };
  const Ctor = W.AudioContext ?? W.webkitAudioContext;
  if (!Ctor) return null;
  try { return new Ctor(); } catch { return null; }
}
