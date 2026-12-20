// Rasterises the SVG icon into the PNG sizes the manifest references.
// Run once: npm run icons  (requires the dev dependency `sharp`).
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const root = path.resolve(process.cwd(), 'public', 'icons');
mkdirSync(root, { recursive: true });
const svg = readFileSync(path.join(root, 'favicon.svg'));

for (const [name, size, pad] of [
  ['icon-192.png', 192, 0],
  ['icon-512.png', 512, 0],
  ['maskable-512.png', 512, 0.12], // 12% safe-zone padding for maskable icons
]) {
  const base = size * (1 - pad * 2);
  const img = sharp(svg, { density: 400 }).resize(Math.round(base), Math.round(base));
  const inner = await img.png().toBuffer();
  const canvas = sharp({
    create: { width: size, height: size, channels: 4, background: { r: 37, g: 99, b: 235, alpha: 1 } },
  });
  const out = await canvas.composite([{ input: inner, left: Math.round((size - base) / 2), top: Math.round((size - base) / 2) }]).png().toBuffer();
  writeFileSync(path.join(root, name), out);
  console.log(`wrote ${path.join(root, name)} (${out.length} bytes)`);
}
