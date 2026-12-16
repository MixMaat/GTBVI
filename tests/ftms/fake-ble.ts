// Nep-Bluetooth-laag voor tests. Simuleert een trainer met een Indoor Bike Data-karakteristiek en een
// Control Point. Alle scenario's (weigeren, time-outs, verbindingsverlies, schrijffouten) zijn instelbaar.
import type { BleCharacteristic, BleDevice, BleGatt, BleLayer, BleService } from '../../src/services/device/ftms/ble';
import { OP, RESULT } from '../../src/services/device/ftms/codec';

export interface FakeOptions {
  hasControlPoint?: boolean;          // false = trainer zonder besturing (alleen sensoren)
  connectMode?: 'ok' | 'fail' | 'hang';
  /** Antwoord van het Control Point op elke opdracht: 'success', 'none' (geen antwoord), of een resultaatcode. */
  controlReply?: 'success' | 'none' | number;
  requestDeviceMode?: 'ok' | 'cancel' | 'fail' | 'denied' | 'notfound';
  /** false = trainer adverteert geen FTMS-service (0x1826) */
  hasFtmsService?: boolean;
  name?: string;
}

export class FakeTrainer {
  readonly writes: number[][] = [];
  /** Laatste zoekopdracht (voor de terugval-test). */
  lastRequest: { acceptAll?: boolean } | null = null;        // alle geschreven opdrachten, als byte-array
  connectCalls = 0;
  requestCalls = 0;
  disconnectCalls = 0;
  failNextWrite = false;
  private ibdListeners: Array<(dv: DataView) => void> = [];
  private cpListeners: Array<(dv: DataView) => void> = [];
  private dropListeners: Array<() => void> = [];
  gattConnected = false;
  opts: Required<Omit<FakeOptions, 'name'>> & { name: string };

  constructor(opts: FakeOptions = {}) {
    this.opts = {
      hasControlPoint: opts.hasControlPoint ?? true,
      connectMode: opts.connectMode ?? 'ok',
      controlReply: opts.controlReply ?? 'success',
      requestDeviceMode: opts.requestDeviceMode ?? 'ok',
      hasFtmsService: opts.hasFtmsService ?? true,
      name: opts.name ?? 'KICKR CORE 2 (test)',
    };
  }

  /** Simuleert een Indoor Bike Data-notificatie. */
  sendIbd(bytes: number[]): void {
    const dv = new DataView(Uint8Array.from(bytes).buffer);
    for (const l of this.ibdListeners) l(dv);
  }

  /** Simuleert een indicatie van het Control Point. */
  sendCpResponse(requestOpcode: number, result: number): void {
    const dv = new DataView(Uint8Array.from([OP.response, requestOpcode, result]).buffer);
    for (const l of this.cpListeners) l(dv);
  }

  /** Simuleert dat de trainer uitvalt (uit of buiten bereik). */
  drop(): void {
    this.gattConnected = false;
    for (const l of this.dropListeners) l();
  }

  layer(): BleLayer {
    const self = this;
    return {
      supported: true,
      async requestDevice(_uuid?: number, o?: { acceptAll?: boolean }): Promise<BleDevice> {
        self.requestCalls += 1;
        self.lastRequest = { acceptAll: o?.acceptAll ?? false };
        if (self.opts.requestDeviceMode === 'cancel') throw Object.assign(new Error('geannuleerd'), { name: 'AbortError' });
        if (self.opts.requestDeviceMode === 'notfound') throw Object.assign(new Error('geen apparaat'), { name: 'NotFoundError' });
        if (self.opts.requestDeviceMode === 'denied') throw Object.assign(new Error('geweigerd'), { name: 'NotAllowedError' });
        if (self.opts.requestDeviceMode === 'fail') throw new Error('kiezer kon niet openen');
        return self.device();
      },
    };
  }

  /** Het apparaat zoals de adapter het ziet. */
  device(): BleDevice {
    const self = this;
    const gatt: BleGatt = {
      get connected() { return self.gattConnected; },
      async connect() {
        self.connectCalls += 1;
        if (self.opts.connectMode === 'fail') throw new Error('verbinding geweigerd');
        if (self.opts.connectMode === 'hang') return new Promise<void>(() => {});
        self.gattConnected = true;
      },
      disconnect() { self.disconnectCalls += 1; self.gattConnected = false; },
      async service(uuid: number): Promise<BleService> {
        if (uuid !== 0x1826 || !self.opts.hasFtmsService) throw new Error('service niet gevonden');
        return {
          async characteristic(cuuid: number): Promise<BleCharacteristic> {
            if (cuuid === 0x2ad2) return self.ibdChar();
            if (cuuid === 0x2ad9) {
              if (!self.opts.hasControlPoint) throw new Error('control point ontbreekt');
              return self.cpChar();
            }
            throw new Error('karakteristiek niet gevonden');
          },
        };
      },
    };
    return {
      name: self.opts.name,
      gatt,
      onDisconnected(listener) { self.dropListeners.push(listener); },
    };
  }

  private ibdChar(): BleCharacteristic {
    const self = this;
    return {
      async startNotifications() {},
      onValue(l) { self.ibdListeners.push(l); },
      async writeWithResponse() { throw new Error('IBD is alleen lezen'); },
    };
  }

  private cpChar(): BleCharacteristic {
    const self = this;
    return {
      async startNotifications() {},
      onValue(l) { self.cpListeners.push(l); },
      async writeWithResponse(bytes: Uint8Array) {
        if (self.failNextWrite) { self.failNextWrite = false; throw new Error('schrijven mislukt'); }
        self.writes.push([...bytes]);
        const reply = self.opts.controlReply;
        if (reply === 'none') return;
        // antwoord asynchroon, zoals een echte trainer
        queueMicrotask(() => self.sendCpResponse(bytes[0]!, reply === 'success' ? RESULT.success : reply));
      },
    };
  }
}
export { RESULT };
