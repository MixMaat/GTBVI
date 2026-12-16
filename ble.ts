// Minimale typen voor het deel van Web Bluetooth dat we gebruiken (de standaard DOM-typen bevatten dit niet).
interface WebBtCharacteristic {
  value: DataView | null;
  startNotifications(): Promise<unknown>;
  addEventListener(type: 'characteristicvaluechanged', l: (e: { target: WebBtCharacteristic }) => void): void;
  writeValueWithResponse(v: BufferSource): Promise<void>;
}
interface WebBtService { getCharacteristic(u: number): Promise<WebBtCharacteristic> }
interface WebBtServer { connected: boolean; connect(): Promise<WebBtServer>; disconnect(): void; getPrimaryService(u: number): Promise<WebBtService> }
interface WebBtDevice {
  name?: string;
  gatt?: WebBtServer;
  addEventListener(type: 'gattserverdisconnected', l: () => void): void;
}
interface WebBtApi {
  requestDevice(o: { filters?: Array<{ services: number[] }>; acceptAllDevices?: boolean; optionalServices: number[] }): Promise<WebBtDevice>;
}

// Bluetooth-laag: een kleine interface boven Web Bluetooth. De FTMS-adapter praat ALLEEN met deze
// interface, nooit rechtstreeks met navigator.bluetooth. Zo zijn alle verbindingsscenario's testbaar.

export interface BleCharacteristic {
  startNotifications(): Promise<void>;
  onValue(listener: (value: DataView) => void): void;
  writeWithResponse(bytes: Uint8Array): Promise<void>;
}

export interface BleService {
  characteristic(uuid: number): Promise<BleCharacteristic>;
}

export interface BleGatt {
  readonly connected: boolean;
  connect(): Promise<void>;
  disconnect(): void;
  service(uuid: number): Promise<BleService>;
}

export interface BleDevice {
  readonly name: string | null;
  readonly gatt: BleGatt;
  onDisconnected(listener: () => void): void;
}

export interface BleLayer {
  /** Is Web Bluetooth beschikbaar in deze omgeving? */
  readonly supported: boolean;
  /** Toont de apparaatkiezer. Gooit bij annuleren (zie isUserCancel). */
  /** acceptAll = toon alle Bluetooth-apparaten (terugval als een trainer FTMS niet adverteert). */
  requestDevice(serviceUuid: number, opts?: { acceptAll?: boolean }): Promise<BleDevice>;
}

/** Herkent het annuleren van de kiezer (gebruiker drukt op Annuleren / sluit de kiezer). */
export function isUserCancel(e: unknown): boolean {
  const name = (e as { name?: string } | null)?.name;
  return name === 'NotFoundError' || name === 'AbortError';
}

/**
 * Echte implementatie over Web Bluetooth. Alleen in de browser; wordt NIET in de tests gebruikt
 * (die gebruiken de nepversie in tests/ftms/fake-ble.ts). Werkt in Chrome/Edge op Android en desktop.
 */
export class WebBluetoothLayer implements BleLayer {
  get supported(): boolean {
    return typeof navigator !== 'undefined' && !!(navigator as unknown as { bluetooth?: unknown }).bluetooth;
  }

  async requestDevice(serviceUuid: number, opts?: { acceptAll?: boolean }): Promise<BleDevice> {
    const bt = (navigator as unknown as { bluetooth: WebBtApi }).bluetooth;
    const d = opts?.acceptAll
      ? await bt.requestDevice({ acceptAllDevices: true, optionalServices: [serviceUuid] } as never)
      : await bt.requestDevice({ filters: [{ services: [serviceUuid] }], optionalServices: [serviceUuid] });
    return wrapWebDevice(d);
  }
}

function wrapWebDevice(d: WebBtDevice): BleDevice {
  return {
    name: d.name ?? null,
    gatt: {
      get connected() { return !!d.gatt?.connected; },
      async connect() { await d.gatt!.connect(); },
      disconnect() { d.gatt?.disconnect(); },
      async service(uuid: number): Promise<BleService> {
        const srv = await d.gatt!.getPrimaryService(uuid);
        return {
          async characteristic(cuuid: number): Promise<BleCharacteristic> {
            const ch = await srv.getCharacteristic(cuuid);
            return {
              startNotifications: async () => { await ch.startNotifications(); },
              onValue(listener) {
                ch.addEventListener('characteristicvaluechanged', (e) => {
                  listener(e.target.value!);
                });
              },
              writeWithResponse: async (bytes) => { await ch.writeValueWithResponse(bytes); },
            };
          },
        };
      },
    },
    onDisconnected(listener) { d.addEventListener('gattserverdisconnected', () => listener()); },
  };
}
