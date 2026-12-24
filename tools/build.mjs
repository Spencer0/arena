// Bundles everything into one self-contained HTML file: no network requests at run time.
import { build, context } from 'esbuild'; import fs from 'fs'; import path from 'path'; import http from 'http';
const root = path.resolve(import.meta.dirname, '..'), serve = process.argv.includes('--serve'), dev = process.argv.includes('--dev') || serve;
const entry = process.argv.find(a => a.startsWith('--entry='))?.slice(8) || 'src/main.js', out = process.argv.find(a => a.startsWith('--out='))?.slice(6) || 'dist/index.html';
const face = (p, fam, w) => `@font-face{font-family:'${fam}';font-weight:${w};font-display:block;src:url(data:font/woff2;base64,${fs.readFileSync(path.join(root, 'node_modules/@fontsource', p)).toString('base64')}) format('woff2')}`;
const fonts = () => [face('alfa-slab-one/files/alfa-slab-one-latin-400-normal.woff2', 'Alfa Slab One', 400), ...[400, 600, 700].map(w => face(`zilla-slab/files/zilla-slab-latin-${w}-normal.woff2`, 'Zilla Slab', w)), face('special-elite/files/special-elite-latin-400-normal.woff2', 'Special Elite', 400)].join('\n');
export async function make() {
  const r = await build({ entryPoints: [path.join(root, entry)], bundle: true, format: 'iife', minify: !dev, write: false, target: 'es2022', legalComments: 'none', define: { DEV: String(dev) } });
  const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'); const css = fs.existsSync(path.join(root, 'src/ui/style.css')) ? fs.readFileSync(path.join(root, 'src/ui/style.css'), 'utf8') : '';
  const html = `<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><title>Undelivered</title>\n<meta name="claude:search" content="Undelivered: an arena-combat roguelite set in a dead-letter post office. Gamepad, GameCube controller or mouse and keyboard.">\n<meta name="viewport" content="width=device-width,initial-scale=1"><style>${fonts()}\n${css}</style></head><body><canvas id="c"></canvas><div id="ui"></div><script>${js}</script></body></html>`;
  fs.mkdirSync(path.dirname(path.join(root, out)), { recursive: true }); fs.writeFileSync(path.join(root, out), html); return html.length;
}
console.log(out, ((await make()) / 1024).toFixed(0) + ' KB');
if (serve) http.createServer(async (q, s) => { try { await make(); s.setHeader('content-type', 'text/html'); s.end(fs.readFileSync(path.join(root, out))); } catch (e) { s.end('<pre>' + e.message); } }).listen(5173, () => console.log('http://localhost:5173'));
