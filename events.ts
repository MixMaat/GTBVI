// Kleine, getypeerde event-bus. Synchroon. Geen globale singleton: elke app krijgt zijn eigen exemplaar.
export type Unsubscribe = () => void;

export class EventBus<E extends Record<string, unknown>> {
  private handlers = new Map<keyof E, Set<(payload: never) => void>>();

  on<K extends keyof E>(event: K, handler: (payload: E[K]) => void): Unsubscribe {
    let set = this.handlers.get(event);
    if (!set) { set = new Set(); this.handlers.set(event, set); }
    set.add(handler as (payload: never) => void);
    return () => { set!.delete(handler as (payload: never) => void); };
  }

  emit<K extends keyof E>(event: K, payload: E[K]): void {
    const set = this.handlers.get(event);
    if (!set) return;
    for (const h of [...set]) (h as (p: E[K]) => void)(payload);
  }

  clear(): void { this.handlers.clear(); }
}
