import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, type App } from '../../src/app';
import { ManualClock } from '../../src/core/clock';
import { SimulatorAdapter } from '../../src/services/device/adapters/simulator';
import { readFileSync } from 'node:fs';

let app: App | undefined;
afterEach(() => { app?.shutdown(); app = undefined; vi.restoreAllMocks(); });

describe('Mixmaat Studio en Playbook', () => {
  it('toont drie tegels met afzonderlijke titels en ondertitels', async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const clock = new ManualClock(0);
    const adapter = new SimulatorAdapter(() => clock.now());
    await adapter.connect();
    app = createApp({ root: document.getElementById('root')!, games: [], adapter, clock, loopMs: null });
    // createApp laadt eerst asynchroon het profiel en plaatst daarna het hoofdmenu.
    await vi.waitFor(() => expect(app?.router.currentId).toBe('home'));
    const cards = Array.from(document.querySelectorAll<HTMLButtonElement>('.gtb-studio-grid > button'));
    expect(cards.map(b => b.querySelector('strong')?.textContent)).toEqual(['GTBVI STUDIO', 'MixMaat', 'Playbook']);
    expect(cards.map(b => b.querySelector<HTMLElement>('.gtb-game-copy')?.dataset.subtitle)).toEqual([
      'Maak je eigen training of route', 'Ontdek meer spellen', 'Ontdek alles van het spel',
    ]);
    expect(cards[2]?.querySelector('img')?.src).toContain('playbook.webp');
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    cards[1]!.click();
    expect(open).toHaveBeenCalledWith('https://mixmaat.vercel.app/', '_blank', 'noopener,noreferrer');
  });

  it('levert het interactieve Playbook met een relatieve teruglink mee als publiek bestand', () => {
    const book = readFileSync('public/playbook/index.html', 'utf8');
    expect(book).toContain('GTB VI | The Vice City Playbook');
    expect(book).toContain('class="return-game" href="../"');
    expect(book).toContain('class="return-game mobile-return" href="../"');
    expect(book).toContain('id="search"');
    expect(book).toContain('id="ftp-input"');
    expect(book).toContain("gameHome.searchParams.set('adapter', adapter)");
    expect(book).toContain('De Stal en Eigen uitzicht');
    expect(book).toContain('Voorkeursomgeving'.toLowerCase());
    expect(book).not.toMatch(/broncode|verhalend uitgediept|aangeleverde spelregels|creatieve uitwerkingen/i);
  });
  it('gebruikt voor alle tien trainingslocaties dezelfde previewklasse en bestaande afbeeldingen', () => {
    const book = readFileSync('public/playbook/index.html', 'utf8');
    const doc = new DOMParser().parseFromString(book, 'text/html');
    const previews = Array.from(doc.querySelectorAll<HTMLImageElement>('#training .locations figure img'));
    expect(previews.map(img => img.alt)).toEqual(['Ocean Drive Fitness', 'Skyline Penthouse', 'Underground Gym', 'Sunset Villa', 'Uitzicht op Philips Stadion', 'De Stal', 'Eigen uitzicht', 'Uitzicht op AZ Stadion', 'Uitzicht op het Colosseum', 'Uitzicht op de Eiffeltoren']);
    for (const img of previews) {
      expect(img.classList.contains('loc')).toBe(true);
      const src = img.getAttribute('src')!;
      if (!src.startsWith('data:')) expect(readFileSync('public/playbook/' + src).length).toBeGreaterThan(0);
    }
    expect(book).toContain('aspect-ratio:16/9');
    expect(doc.querySelector('#profiel')?.textContent).toContain('AZ-wielrenster');
  });

});
