/**
 * Republish the Verdant site to the GitHub Pages root.
 *
 * Builds ascii-flora/ with Vite, then copies the produced site
 * (index.html, assets/, icons/, manifest.webmanifest, sw.js)
 * into the repository root so GitHub Pages serves it directly.
 *
 * Usage:  node sync-site.mjs
 * Then:   git add -A && git commit -m "..." && git push
 */
import { cpSync, readdirSync, rmSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const srcDir = resolve(root, 'ascii-flora');
const distDir = resolve(srcDir, 'dist');

console.log('▸ Building ascii-flora with Vite…');
execSync('npm run build', { cwd: srcDir, stdio: 'inherit' });

console.log('▸ Cleaning previously published assets from repo root…');
for (const dir of ['assets', 'icons']) {
  rmSync(resolve(root, dir), { recursive: true, force: true });
}

console.log('▸ Copying dist/ → repo root…');
for (const entry of readdirSync(distDir)) {
  cpSync(resolve(distDir, entry), resolve(root, entry), { recursive: true });
  console.log(`  ✓ ${entry}`);
}

console.log('\nDone. Commit & push to redeploy GitHub Pages.');