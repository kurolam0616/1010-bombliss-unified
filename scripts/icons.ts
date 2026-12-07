// Brand icons from ONE source: assets/branding/icon-512.png (mined from the
// Flutter/TSP releases, which is what users already installed).
//   node scripts/icons.ts
import sharp from 'sharp';
import { mkdirSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SRC = path.join(root, 'assets/branding/icon-512.png');
const BG = '#0b0b1a'; // brand navy, also the adaptive-icon background

async function png(size: number, out: string) {
  mkdirSync(path.dirname(out), { recursive: true });
  await sharp(SRC).resize(size, size, { fit: 'cover' }).png({ compressionLevel: 9 }).toFile(out);
  return out;
}

/** minimal ICO container holding a 256×256 PNG (Windows Vista+ accepts PNG payloads) */
async function ico(out: string) {
  const size = 256;
  const payload = await sharp(SRC).resize(size, size).png().toBuffer();
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);
  const entry = Buffer.alloc(16);
  entry[0] = 0; // 256 px
  entry[1] = 0;
  entry[2] = 0;
  entry[3] = 0;
  entry.writeUInt16LE(1, 4);
  entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(payload.length, 8);
  entry.writeUInt32LE(22, 12);
  writeFileSync(out, Buffer.concat([header, entry, payload]));
  return out;
}

const written: string[] = [];
written.push(await png(192, path.join(root, 'public/icon-192.png')));
written.push(await png(512, path.join(root, 'public/icon-512.png')));
written.push(await png(180, path.join(root, 'public/apple-touch-icon.png')));
written.push(await png(32, path.join(root, 'public/favicon.png')));
written.push(await png(512, path.join(root, 'build/icon.png')));
written.push(await ico(path.join(root, 'build/icon.ico')));

// Capacitor launcher icons (density buckets). Adaptive foreground art is kept in
// the 72dp safe zone of the 108dp canvas (66%), so no mask crops the logo.
const dens: Array<[string, number]> = [
  ['mdpi', 48], ['hdpi', 72], ['xhdpi', 96], ['xxhdpi', 144], ['xxxhdpi', 192],
];
const resDir = path.join(root, 'android/app/src/main/res');
if (existsSync(resDir)) {
  for (const [d, size] of dens) {
    written.push(await png(size, path.join(resDir, `mipmap-${d}/ic_launcher.png`)));
    written.push(await png(Math.round(size * 2), path.join(resDir, `mipmap-${d}/ic_launcher_round.png`)));
    const fg = Math.round(size * 2);
    const inner = Math.round(fg * 0.66);
    const buf = await sharp({
      create: { width: fg, height: fg, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    }).png().toBuffer();
    const art = await sharp(SRC).resize(inner, inner, { fit: 'cover' }).png().toBuffer();
    // the adaptive-icon xml points at @mipmap/ic_launcher_foreground, so write there
    const out = path.join(resDir, `mipmap-${d}/ic_launcher_foreground.png`);
    mkdirSync(path.dirname(out), { recursive: true });
    await sharp(buf).composite([{ input: art, gravity: 'center' }]).png().toFile(out);
    written.push(out);
  }
  // drop the Capacitor placeholder foregrounds that would shadow the real ones
  for (const [d] of dens) {
    const stale = path.join(resDir, `drawable-${d}/ic_launcher_foreground.png`);
    if (existsSync(stale)) rmSync(stale);
  }
  const colors = path.join(resDir, 'values/ic_launcher_background.xml');
  mkdirSync(path.dirname(colors), { recursive: true });
  writeFileSync(colors, `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">${BG}</color>
</resources>
`);
  written.push(colors);
}

console.log(`icons: ${written.length} files from assets/branding/icon-512.png`);
