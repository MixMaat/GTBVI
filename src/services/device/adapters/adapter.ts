// Gedeelde interface voor trainer-adapters. Simulator en FTMS implementeren dezelfde interface;
// de Device Manager weet niet welke van de twee gebruikt wordt.
export type ConnectionState = 'disconnected' | 'scanning' | 'connecting' | 'connected' | 'reconnecting' | 'error';

export interface RawSensors {
  readonly power: number | null;
  readonly cadence: number | null;
  readonly speed: number | null;
  readonly heartRate: number | null;
  readonly at: number;            // tijdstip van de meting (ms, zelfde klok als de manager)
}

/** Fouten die de veiligheid raken. De Device Manager geeft bij elke fout alle leases vrij. */
export interface AdapterError {
  readonly kind: 'lost' | 'command' | 'refused' | 'timeout' | 'connect';
  readonly message: string;
}

export interface TrainerAdapter {
  readonly kind: 'ftms' | 'simulator';
  /** Huidige verbindingsstand. Nodig zodat de manager ook een reeds verbonden adapter goed leest. */
  readonly state: ConnectionState;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  onSensors(listener: (s: RawSensors) => void): () => void;
  onConnection(listener: (state: ConnectionState) => void): () => void;
  onError(listener: (e: AdapterError) => void): () => void;
  /** ERG-doel. Kan gooien bij een directe fout; asynchrone fouten gaan via onError. */
  setTargetPower(watts: number): void;
  /** SIM-modus. */
  setSimulation(gradePercent: number): void;
  /** Veilige stand: weerstand naar nul, controle loslaten. Mag NOOIT gooien. */
  safeStop(): void;
}
