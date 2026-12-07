// Collapse the vite build into ONE html file that runs from file:// with no
// siblings: dist-single/index.html.  Run after `vite build`.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const dist = path.join(root, 'dist');
const outDir = path.join(root, 'dist-single');

let html = readFileSync(path.join(dist, 'index.html'), 'utf8');

function dataUri(file: string, mime: string) {
  return `data:${mime};base64,` + readFileSync(file).toString('base64');
}

// inline stylesheets
html = html.replace(/<link[^>]+rel="stylesheet"[^>]*href="\.\/([^"]+)"[^>]*>/g, (_m, href: string) => {
  const css = readFileSync(path.join(dist, href), 'utf8');
  return `<style>\n${css}\n</style>`;
});

// inline the module bundle
html = html.replace(/<script([^>]*)src="\.\/([^"]+)"([^>]*)><\/script>/g, (_m, a: string, src: string, b: string) => {
  let js = readFileSync(path.join(dist, src), 'utf8');
  js = js.replace(/<\/script/gi, '<\\/script');
  return `<script type="module">\n${js}\n</script>`;
});

// inline icons, drop manifest (file:// cannot install a PWA anyway)
html = html.replace(/<link[^>]+rel="manifest"[^>]*>/g, '');
html = html.replace(/<link[^>]+rel="icon"[^>]*>/g, (m) => m.replace(/href="\.\/[^"]+"/, `href="${dataUri(path.join(dist, 'favicon.png'), 'image/png')}"`));
html = html.replace(/<link[^>]+rel="apple-touch-icon"[^>]*>/g, (m) => m.replace(/href="\.\/[^"]+"/, `href="${dataUri(path.join(dist, 'apple-touch-icon.png'), 'image/png')}"`));

mkdirSync(outDir, { recursive: true });
writeFileSync(path.join(outDir, 'index.html'), html);

// hard rule: the single file must not reference any sibling asset
const refs = [...html.matchAll(/(?:src|href)="(?!data:|#)([^"]+)"/g)].map((m) => m[1]);
const external = refs.filter((r) => !r.startsWith('http'));
if (external.length) {
  console.error('single-file build still references external files:', external);
  process.exit(1);
}

const size = statSync(path.join(outDir, 'index.html')).size;
const files = readdirSync(outDir);
console.log(`single-file: dist-single/index.html ${(size / 1024).toFixed(1)} KB, ${files.length} file(s)`);
