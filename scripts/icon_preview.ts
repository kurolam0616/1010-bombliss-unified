// Preview how Android composes the adaptive icon (108dp canvas, 72dp safe zone)
// so a black-square icon is caught by looking, not by hoping.
import sharp from 'sharp';
import path from 'node:path';

const root = process.argv[2] ?? '/workspace/02-projects/1010-bombliss-unified';
const res = path.join(root, 'android/app/src/main/res');
const size = 432; // 108dp at xxxhdpi
const bg = '#0b0b1a';

const fg = await sharp(path.join(res, 'mipmap-xxxhdpi/ic_launcher_foreground.png'))
  .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .png()
  .toBuffer();

const composed = await sharp({ create: { width: size, height: size, channels: 4, background: bg } })
  .composite([{ input: fg, gravity: 'center' }])
  .png()
  .toBuffer();

// mask preview (circle) next to the square, both at 216px
const square = await sharp(composed).resize(216, 216).png().toBuffer();
const circleMask = Buffer.from(
  `<svg width="216" height="216"><circle cx="108" cy="108" r="108" fill="#fff"/></svg>`,
);
const circular = await sharp(composed).resize(216, 216)
  .composite([{ input: circleMask, blend: 'dest-in' }])
  .png().toBuffer();

const out = path.join(root, 'build/android-adaptive-preview.png');
await sharp({ create: { width: 460, height: 246, channels: 4, background: '#050510' } })
  .composite([
    { input: square, left: 8, top: 15 },
    { input: circular, left: 236, top: 15 },
  ])
  .png()
  .toFile(out);
console.log('preview:', out);
