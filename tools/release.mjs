// Inscrit dans index.html et sw.js le numéro de version et l'empreinte de chaque fichier de l'app.
// npm run release          écrit
// npm run release:check    vérifie seulement (échoue si un fichier a changé sans être réinscrit)
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
const root = new URL('../', import.meta.url);
const read = f => readFileSync(new URL(f, root));
const check = process.argv.includes('--check');
const { version } = JSON.parse(read('package.json'));
const html = read('index.html').toString();
const newHtml = html.replace(/(<meta name="fonte-version" content=")[^"]*/, `$1${version}`);
const assets = [...new Set([...html.matchAll(/(?:src|href)="([^"#:]+)"/g)].map(m => m[1]))].sort();
const sha = b => createHash('sha256').update(b).digest('hex').slice(0, 16);
const files = { 'index.html': sha(newHtml) };
for (const f of assets) files[f] = sha(read(f));
const build = sha(JSON.stringify(files)).slice(0, 8);
const sw = read('sw.js').toString();
const newSw = sw.replace(/const VERSION = [\s\S]*?\nconst FILES = \{[\s\S]*?\};/, () =>
  `const VERSION = 'fonte-${version}-${build}';\nconst FILES = {\n${Object.entries(files).map(([f, h]) => `  '${f}': '${h}',`).join('\n')}\n};`);
if (check) {
  if (newHtml !== html || newSw !== sw) { console.error('Fichiers modifiés sans mise à jour de la version : lance « npm run release ».'); process.exit(1); }
  console.log(`Version ${version} (${build}) à jour.`);
} else {
  writeFileSync(new URL('index.html', root), newHtml);
  writeFileSync(new URL('sw.js', root), newSw);
  console.log(`Version ${version} (${build}) inscrite.`);
}
