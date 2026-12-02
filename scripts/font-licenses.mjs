import { mkdir, readFile, writeFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

const ids = ['inter', 'manrope', 'dm-sans', 'playfair-display', 'cormorant-garamond', 'lora'];
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const builtFonts = new Map();
for (const file of await readdir('dist/assets')) {
  if (file.endsWith('.woff2')) builtFonts.set(hash(await readFile(join('dist/assets', file))), file);
}
const report = [];
await mkdir('dist/licenses/fonts', { recursive: true });
for (const id of ids) {
  const root = join('node_modules/@fontsource-variable', id);
  let metadata;
  try { metadata = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; report.push({ id, incorporated: false }); continue; }
  if (metadata.version !== '5.3.0' || metadata.license !== 'OFL-1.1') throw new Error(`Versão/licença não revisada de ${id}. Solicite aprovação antes de incorporar.`);
  const license = await readFile(join(root, 'LICENSE'), 'utf8');
  if (!license.includes('SIL OPEN FONT LICENSE')) throw new Error(`Licença ausente ou inválida: ${id}`);
  const variants = JSON.parse(await readFile(join(root, 'metadata.json'), 'utf8'));
  const requiredWeights = [400, 500, 600, 700];
  if (!requiredWeights.every((weight) => variants.weights.includes(weight)) || !variants.styles.includes('normal')) throw new Error(`Variantes obrigatórias ausentes: ${id}`);
  const files = new Set();
  for (const css of variants.styles.includes('italic') ? ['index.css', 'wght-italic.css'] : ['index.css']) {
    const content = await readFile(join(root, css), 'utf8');
    for (const match of content.matchAll(/url\(\.\/files\/([\w.-]+\.woff2)\)/g)) files.add(match[1]);
  }
  if (!files.size) throw new Error(`WOFF2 ausente: ${id}`);
  const assets = [];
  for (const file of files) {
    const bytes = await readFile(join(root, 'files', file));
    const sha256 = hash(bytes);
    if (bytes.toString('ascii', 0, 4) !== 'wOF2' || bytes.readUInt32BE(8) !== bytes.length || !builtFonts.has(sha256)) throw new Error(`Fonte inválida ou ausente do build: ${id}/${file}`);
    assets.push({ file, build: builtFonts.get(sha256), bytes: bytes.length, sha256 });
  }
  await writeFile(join('dist/licenses/fonts', `${id}.txt`), license);
  report.push({ id, version: metadata.version, license: metadata.license, incorporated: true, family: variants.family, revision: variants.version, weights: variants.weights, styles: variants.styles, verifiedWeights: requiredWeights, assets });
}
await writeFile('dist/licenses/fonts/manifest.json', JSON.stringify(report, null, 2) + '\n');
const missing = report.filter((font) => !font.incorporated);
if (missing.length) console.warn(`Fontes ainda não incorporadas: ${missing.map((font) => font.id).join(', ')}. A biblioteca bloqueará fontes ausentes.`);
else console.log('Seis famílias locais e suas licenças OFL-1.1 incorporadas.');
