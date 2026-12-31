// Hosting en publicatie: controleert de bestanden die GitHub Pages nodig heeft, zonder hardgecodeerde rootpaden.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');
function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

describe('hosting – GitHub Pages /GTBVI/', () => {
  it('manifest is geldig en gebruikt relatieve paden', () => {
    const m = JSON.parse(read('public/manifest.webmanifest'));
    expect(m.start_url).toBe('./');
    expect(m.scope).toBe('./');
    expect(m.display).toBe('fullscreen');
    for (const icon of m.icons) expect(icon.src.startsWith('./') || !icon.src.startsWith('/')).toBe(true);
  });
  it('Studio start geinstalleerd in fullscreen en behoudt relatieve scope', () => {
    const m = JSON.parse(read('public/studio/manifest.webmanifest'));
    expect(m.display).toBe('fullscreen');
    expect(m.display_override).toEqual(['fullscreen', 'standalone']);
    expect(m.scope).toBe('./');
    expect(m.start_url).toBe('./#route');
  });

  it('fullscreenvraag loopt in game via centraal meldingenbeheer en in Studio via de bestaande HTML', () => {
    // De game gebruikt sinds downloadbeheer de centrale overlay; geen tweede inline dialoog.
    expect(read('index.html')).not.toContain('gtb-fullscreen-no');
    expect(read('src/main.ts')).toMatch(/attachDownloadCenter\(app,\s*registration\)/);
    const center = read('src/ui/download-center.ts');
    expect(center).toContain('Wil je overschakelen naar volledig scherm?');
    expect(center).toContain('gtb-fullscreen-choice-v1');
    expect(center).toContain('NEE, DOORGAAN');
    // Studio is een afzonderlijke HTML-app en houdt de oorspronkelijke dialoog.
    for (const f of ['public/studio/index.html', 'public/studio.html']) {
      expect(read(f)).toContain('Wil je overschakelen naar volledig scherm?');
      expect(read(f)).toContain('gtb-fullscreen-no');
    }
    expect(read('src/app.ts')).not.toContain('autoFullscreenAttempted');
  });

  it('de iconen die het manifest noemt bestaan', () => {
    for (const f of ['public/icon-192.png', 'public/icon-512.png']) expect(() => statSync(join(ROOT, f))).not.toThrow();
  });

  it('de service worker gebruikt alleen relatieve paden (geen /-root)', () => {
    const sw = read('public/sw.js');
    expect(sw).not.toMatch(/['"]\/(?!\/)[a-z]/);   // geen '/iets' als absoluut pad
    expect(sw).toContain("'./index.html'");
  });

  it('de Vite-basis is /GTBVI/ (en niet hardgecodeerd in de broncode)', () => {
    const basis = process.env.GTB_BASE ?? '/GTBVI/';
    expect(read('vite.config.ts')).toContain("'/GTBVI/'");   // standaard basispad in de configuratie
    expect(basis).toMatch(/^\/.*\/$/);
    const srcFiles = walk(join(ROOT, 'src')).filter((f) => f.endsWith('.ts'));
    for (const f of srcFiles) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).not.toMatch(/['"`]\/wanted-ride\//);
      expect(src, f).not.toMatch(/['"`]\/GTBVI\//);
    }
  });

  it('er staat geen Supabase-service-role-sleutel in de broncode of de publieke bestanden', () => {
    const files = [...walk(join(ROOT, 'src')), ...walk(join(ROOT, 'public')), join(ROOT, 'index.html'), join(ROOT, 'ftms-check.html')];
    for (const f of files) {
      if (!/\.(ts|js|html|json|webmanifest|md)$/.test(f)) continue;
      const txt = readFileSync(f, 'utf8');
      expect(txt, f).not.toMatch(/service_role|sb_secret|SUPABASE_SERVICE_ROLE_KEY\s*[=:]\s*['"][^'"]+['"]/);
    }
  });
});
