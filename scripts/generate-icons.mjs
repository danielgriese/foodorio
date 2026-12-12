/**
 * Renders the PWA / home-screen icons in public/icons from the Foodorio mark
 * (the same drawing as src/components/logo.tsx). Run: node scripts/generate-icons.mjs
 * The PNGs are committed; rerun only when the mark changes.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import sharp from "sharp";

const OLIVE = "#4f5420"; // --primary, oklch(0.43 0.075 115)
const BOWL = "#fcf9f4";
const LEAF = "#e8c35a";

const mark = `
  <path d="M14 33h36a18 18 0 0 1-36 0Z" fill="${BOWL}"/>
  <path d="M32 31c0-7 3-12 10-14-1 7-4 11-10 14Z" fill="${LEAF}"/>
  <path d="M31 31c-1-5-4-8-9-9 0 5 3 8 9 9Z" fill="${LEAF}" opacity="0.75"/>`;

// Rounded tile for "any" icons; full-bleed with the mark inside the safe zone for maskable.
const rounded = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="18" fill="${OLIVE}"/>${mark}</svg>`;
// iOS rounds the corners itself, so the touch icon is a full square.
const square = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="${OLIVE}"/>${mark}</svg>`;
// Maskable: the mark shrinks to 78% (inside the 80% safe circle) on a full-bleed tile.
const maskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="${OLIVE}"/><g transform="translate(7.04 7.04) scale(0.78)">${mark}</g></svg>`;

const outDir = path.resolve(import.meta.dirname, "../public/icons");
await mkdir(outDir, { recursive: true });

const targets = [
  ["favicon-32.png", rounded, 32],
  ["icon-192.png", rounded, 192],
  ["icon-512.png", rounded, 512],
  ["apple-touch-icon.png", square, 180],
  ["icon-maskable-512.png", maskable, 512],
];

for (const [name, svg, size] of targets) {
  await writeFile(
    path.join(outDir, name),
    await sharp(Buffer.from(svg), { density: 384 }).resize(size, size).png().toBuffer(),
  );
  console.log(`wrote public/icons/${name}`);
}
