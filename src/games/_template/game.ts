// SPELSJABLOON. Kopieer deze map naar src/games/<id>/, hernoem de id in meta, en vul de lifecycle in.
// Mappen die met "_" beginnen worden NIET geregistreerd; dit bestand is alleen een startpunt en wordt
// wel door de contracttests gecontroleerd, zodat het sjabloon zelf altijd werkt.
import type { GameModule, GameInstance, GameContext, GameResult, HudModel } from '../../types/game';

const module: GameModule = {
  meta: {
    id: 'template',                     // = mapnaam (na kopiëren: de nieuwe id)
    title: 'Sjabloon',                  // in het menu in hoofdletters
    icon: './icon.png',
    description: 'Een leeg spel als startpunt voor nieuwe spellen.',
    category: 'training',
    order: 9999,
    kind: 'offline',                    // offline | online | both
    requires: {},                       // alleen wat nodig is: control, multiplayer, server, audio
    hud: { fields: ['power', 'timer'] },
  },

  create(ctx: GameContext): GameInstance {
    // Geen timers, listeners of trainerverbinding hier: alles pas in start().
    let elapsed = 0;
    let running = false;
    let disposed = false;

    return {
      prepare() { /* voorbereidingsscherm: lezen, nog niets starten */ },
      start() { elapsed = 0; running = true; },
      update(dt) { if (running) elapsed += dt; },
      render(rc) { rc.text(String(Math.round(elapsed)), 10, 20); },
      hud(): HudModel {
        const snap = ctx.device.snapshot();
        return { fields: [
          { key: 'power', value: snap.power, unit: 'W' },
          { key: 'timer', value: Math.round(elapsed), unit: 's' },
        ] };
      },
      pause() { running = false; },
      resume() { running = true; },
      stop(): GameResult | null {
        running = false;
        return { gameId: 'template', startedAt: 0, durationS: elapsed, metrics: [] };
      },
      dispose() {
        if (disposed) return;       // idempotent
        disposed = true;
        running = false;
      },
    };
  },
};

export default module;
