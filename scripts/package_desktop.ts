// Package the desktop build with @electron/packager.
//   node scripts/package_desktop.ts linux x64
//   node scripts/package_desktop.ts win32 x64
import packager from '@electron/packager';
import { existsSync, readdirSync, rmSync, statSync } from 'node:fs';
import { zipDir } from './zip.ts';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const platform = (process.argv[2] ?? 'linux') as 'linux' | 'win32';
const arch = (process.argv[3] ?? 'x64') as 'x64' | 'arm64';
const NAME = 'Bombliss1010';

const keep = /^\/(package\.json|electron($|\/)|dist-single($|\/)|build($|\/))/;
const paths = await packager({
  dir: root,
  out: path.join(root, 'out'),
  name: NAME,
  platform,
  arch,
  icon: path.join(root, 'build', platform === 'win32' ? 'icon.ico' : 'icon.png'),
  overwrite: true,
  asar: true,
  prune: true,
  ignore: (p: string) => {
    if (p === '' || p === '/') return false;
    if (keep.test(p)) return false;
    // eslint-disable-next-line no-console
    return true;
  },
  appCopyright: '1010! Bombliss — TSP edition rules',
  appVersion: '3.2.0',
});

const dir = paths[0];
const size = (d: string): number => {
  let total = 0;
  for (const entry of readdirSync(d, { withFileTypes: true })) {
    const full = path.join(d, entry.name);
    if (entry.isDirectory()) total += size(full);
    else if (entry.isFile()) total += statSync(full).size;
  }
  return total;
};
console.log(`${platform}-${arch}: ${path.relative(root, dir)} (${(size(dir) / 1024 / 1024).toFixed(1)} MB unpacked)`);

// archive next to the packaged dir so the artefact is shippable
const archive = path.join(root, 'out', `${NAME}-${platform}-${arch}.zip`);
if (existsSync(archive)) rmSync(archive);
const bytes = zipDir(dir, archive);
console.log(`archive: out/${path.basename(archive)} (${(bytes / 1024 / 1024).toFixed(1)} MB)`);
