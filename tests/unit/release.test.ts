// Releasecontrole: repositoryhygiëne, workflow, service worker en PWA. Geen netwerk, alleen bestanden.
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');

describe('repositoryhygiëne', () => {
  it('.gitignore sluit node_modules, dist en geheimen uit', () => {
    const gi = read('.gitignore');
    for (const pat of ['node_modules/', 'dist/', '.env', '*.pem', '*.key']) expect(gi).toContain(pat);
  });

  it('.nojekyll wordt door de Pages-workflow vóór build en tests aangemaakt', () => {
    // GitHub's web-uploader kan dotfiles overslaan. De workflow maakt het bestand
    // daarom expliciet aan; verify-dist.mjs controleert vervolgens dist/.nojekyll.
    const wf = read('.github/workflows/pages.yml');
    expect(wf).toContain('mkdir -p public && touch public/.nojekyll');
  });

  it('package.json heeft alleen exact vastgepinde versies (geen ^ of ~)', () => {
    const pkg = JSON.parse(read('package.json'));
    const all = { ...pkg.dependencies, ...pkg.devDependencies };
    for (const [name, v] of Object.entries(all)) expect(String(v), name).toMatch(/^\d+\.\d+\.\d+/);
  });
});

describe('deploy-workflow (GitHub Pages)', () => {
  const wf = read('.github/workflows/pages.yml');

  it('gebruikt de officiële Pages-acties en de juiste permissies', () => {
    for (const a of ['actions/checkout@93cb6efe18208431cddfb8368fd83d5badbf9bfd', 'actions/setup-node@a0853c24544627f65ddf259abe73b1d18a591444', 'actions/configure-pages@45bfe0192ca1faeb007ade9deae92b16b8254a0d', 'actions/upload-pages-artifact@fc324d3547104276b827a68afc52ff2a11cc49c9', 'actions/deploy-pages@368f82528645a54fb793d4d04e342629a3f51346']) {
      expect(wf).toContain(a);
    }
    // alle acties vastgepind op een commit-SHA, geen losse tags
    expect(wf).not.toMatch(/uses: [^\n#]+@v\d/);
    // De workflow heeft standaard alleen leesrechten. Publicatierechten
    // worden uitsluitend aan de afzonderlijke deploy-job toegekend.
    const globalPerm = wf.slice(wf.indexOf('permissions:'), wf.indexOf('concurrency:'));
    expect(globalPerm).toMatch(/contents: read/);
    expect(globalPerm).not.toMatch(/pages: write|id-token: write|contents: write/);
    const deployJob = wf.slice(wf.indexOf('  deploy:'));
    expect(deployJob).toMatch(/pages: write/);
    expect(deployJob).toMatch(/id-token: write/);
  });

  it('voert tests, typecheck, build en build-controle uit vóór de deploy', () => {
    const order = ['npm test', 'npm run typecheck', 'npm run build', 'verify-dist.mjs'].map((c) => wf.indexOf(c));
    expect(order.every((i) => i > -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('gebruikt npm ci (reproduceerbaar via lockbestand) en Node 24', () => {
    expect(wf).toContain('npm ci');
    expect(wf).toMatch(/node-version: '24'/);
    expect(wf).toContain('touch public/.nojekyll');
  });

  it('uploadt alleen dist/ als artifact', () => {
    expect(wf).toMatch(/path: dist/);
    expect(wf).not.toMatch(/path: \.\s*$/m);
  });

  it('bevat geen geheimen en gebruikt geen persoonlijke tokens', () => {
    expect(wf).not.toMatch(/secrets\./);
    expect(wf).not.toMatch(/service_role|sb_secret|ghp_|github_pat_/);
  });

  it('test automatisch bij commits en pull requests naar main', () => {
    expect(wf).toMatch(/on:[\s\S]*push:[\s\S]*branches:[\s\S]*- main/);
    expect(wf).toMatch(/pull_request:[\s\S]*branches:[\s\S]*- main/);
    expect(wf).toContain('workflow_dispatch:');
  });

  it('publiceert alleen na geslaagde controles vanaf main', () => {
    const deployJob = wf.slice(wf.indexOf('  deploy:'));
    expect(deployJob).toMatch(/if: github\.event_name != 'pull_request' && github\.ref == 'refs\/heads\/main'/);
    expect(deployJob).toMatch(/needs: test-and-build/);
  });

  it('breekt een lopende workflow niet af door een nieuwere commit', () => {
    expect(wf).toMatch(/cancel-in-progress: false/);
  });
});

describe('service worker en PWA', () => {
  const sw = read('public/sw.js');

  it('geen skipWaiting: een update wordt niet midden in een rit toegepast', () => {
    expect(sw).not.toContain('skipWaiting');
    expect(sw).not.toContain('clients.claim');
  });

  it('gebruikt alleen relatieve paden (werkt onder /GTBVI/)', () => {
    expect(sw).not.toMatch(/['"]\/(?!\/)[a-zA-Z]/);
    expect(sw).toContain("'./index.html'");
  });

  it('cachet alleen eigen bestanden (zelfde origin) en ruimt oude caches op', () => {
    expect(sw).toContain('self.location.origin');
    expect(sw).toMatch(/caches\.delete/);
  });

  it('manifest: relatieve start_url en scope, en de iconen bestaan in public/', () => {
    const m = JSON.parse(read('public/manifest.webmanifest'));
    expect(m.start_url).toBe('./');
    expect(m.scope).toBe('./');
    for (const i of m.icons) expect(existsSync(join(ROOT, 'public', i.src))).toBe(true);
  });

  it('spelicoon verwijst naar een bestand dat bestaat', () => {
    expect(existsSync(join(ROOT, 'public/icon-192.png'))).toBe(true);
  });
});

describe('veiligheid van de frontend', () => {
  it('de broncode gebruikt geen eval of new Function', () => {
    const { readdirSync, statSync } = require('node:fs') as typeof import('node:fs');
    const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
    for (const f of walk(join(ROOT, 'src')).filter((x) => x.endsWith('.ts'))) {
      const s = readFileSync(f, 'utf8');
      expect(s, f).not.toMatch(/\beval\(|new Function\(/);
    }
  });
});
