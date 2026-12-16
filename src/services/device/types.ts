// Interface die de GameSession van de Device Manager verwacht. De Device Manager zelf staat in manager.ts.
import type { ControlLeaseHandle, ControlMode, FrameInput } from '../../types/game';

export type Unsubscribe = () => void;

export interface DeviceControl {
  /** Huidige (geldige) sensorwaarden. Ontbrekende of verouderde waarden zijn null. */
  snapshot(): FrameInput;
  /** Vraagt de trainer voor één eigenaar (spelsessie). Geeft null als de trainer niet beschikbaar is of bezet. */
  requestControl(owner: string, mode: ControlMode): ControlLeaseHandle | null;
  /** Veilige stop van alle leases van deze eigenaar. Mag altijd worden aangeroepen, ook als er niets is. */
  releaseOwner(owner: string, reason: string): void;
  /** Meldt dat de eigenaar nog actief is (watchdog). */
  touch(owner: string): void;
  /** Wordt aangeroepen als de trainer de verbinding verliest. */
  onDisconnect(listener: () => void): Unsubscribe;
}
