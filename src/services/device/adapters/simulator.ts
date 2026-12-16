// Simulator-adapter: zelfde interface als de echte trainer, zonder hardware.
// Gebruikt voor de preview, de tests en het ontwikkelen zonder trainer.
import type { AdapterError, ConnectionState, RawSensors, TrainerAdapter } from './adapter';

export class SimulatorAdapter implements TrainerAdapter {
  readonly kind = 'simulator' as const;
  private sensorListeners = new Set<(s: RawSensors) => void>();
  private connListeners = new Set<(s: ConnectionState) => void>();
  private errorListeners = new Set<(e: AdapterError) => void>();
  private state_: ConnectionState = 'disconnected';
  get state(): ConnectionState { return this.state_; }
  private power = 0;
  private cadence = 0;
  private speed: number | null = null;   // standaard geen snelheidsmeting: het spel rekent dan met het model

  /** Geregistreerde commando's, voor tests: laat zien wat de manager naar de trainer stuurde. */
  readonly commands: Array<{ type: 'erg' | 'sim' | 'stop'; value?: number }> = [];
  /** Zet dit op true om de volgende setTargetPower-aanroep te laten falen (fouttest). */
  failNextPower = false;
  now: () => number;

  constructor(now: () => number = () => Date.now()) { this.now = now; }

  async connect(): Promise<void> {
    this.setState('connecting');
    this.setState('connected');
  }

  async disconnect(): Promise<void> {
    this.setState('disconnected');
  }

  /** Simuleert een meting. Geeft de sensors door aan luisteraars. */
  emit(sensors: { power: number; cadence?: number; speed?: number; heartRate?: number | null }): void {
    this.power = sensors.power;
    this.cadence = sensors.cadence ?? this.cadence;
    if (sensors.speed !== undefined) this.speed = sensors.speed;
    const s: RawSensors = {
      power: this.power, cadence: this.cadence, speed: this.speed,
      heartRate: sensors.heartRate ?? null, at: this.now(),
    };
    for (const l of this.sensorListeners) l(s);
  }

  /** Simuleert verbindingsverlies (bv. trainer uit of uit bereik). Meldt ook een veiligheidsfout. */
  forceDisconnect(): void {
    for (const l of this.errorListeners) l({ kind: 'lost', message: 'simulator: verbinding verloren' });
    this.setState('disconnected');
  }

  /** Simuleert een fout van de trainer (voor tests). */
  emitError(e: AdapterError): void { for (const l of this.errorListeners) l(e); }

  onError(listener: (e: AdapterError) => void): () => void {
    this.errorListeners.add(listener);
    return () => { this.errorListeners.delete(listener); };
  }

  onSensors(listener: (s: RawSensors) => void): () => void {
    this.sensorListeners.add(listener);
    return () => { this.sensorListeners.delete(listener); };
  }

  onConnection(listener: (state: ConnectionState) => void): () => void {
    this.connListeners.add(listener);
    return () => { this.connListeners.delete(listener); };
  }

  setTargetPower(watts: number): void {
    if (this.state_ !== 'connected') throw new Error('trainer niet verbonden');
    if (this.failNextPower) { this.failNextPower = false; throw new Error('simulator: commando geweigerd'); }
    this.commands.push({ type: 'erg', value: watts });
  }

  setSimulation(gradePercent: number): void {
    if (this.state_ !== 'connected') throw new Error('trainer niet verbonden');
    this.commands.push({ type: 'sim', value: gradePercent });
  }

  safeStop(): void {
    // Mag nooit gooien: dit is de laatste verdedigingslinie.
    this.commands.push({ type: 'stop' });
  }

  private setState(s: ConnectionState): void {
    this.state_ = s;
    for (const l of this.connListeners) l(s);
  }
}
