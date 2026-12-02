import { createHash } from 'node:crypto';
import { mkdtemp, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { build } from 'vite';
import { FONT_CATALOG } from '../src/fonts/catalog';

it('emite todos os WOFF2 importados como arquivos íntegros, inclusive Manrope Cyrillic Extended', async () => {
  // Build real isolado: não depende de dist antigo e não sobrescreve o build do usuário.
  const output = await mkdtemp(join(tmpdir(), 'inlote-font-build-'));
  await build({ configFile: 'vite.config.ts', logLevel: 'silent', build: { outDir: output, emptyOutDir: false } });
  const digest = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
  const emitted = new Map<string, string>();
  let css = '';
  for (const file of await readdir(join(output, 'assets'))) {
    const bytes = await readFile(join(output, 'assets', file));
    if (file.endsWith('.woff2')) emitted.set(digest(bytes), file);
    if (file.endsWith('.css')) css += bytes.toString();
  }
  expect(css).not.toMatch(/data:font\//);
  for (const font of FONT_CATALOG) {
    const root = join('node_modules/@fontsource-variable', font.id);
    const files = new Set<string>();
    for (const entry of font.italic ? ['index.css', 'wght-italic.css'] : ['index.css']) {
      const source = await readFile(join(root, entry), 'utf8');
      for (const match of source.matchAll(/url\(\.\/files\/([\w.-]+\.woff2)\)/g)) files.add(match[1]);
    }
    expect(files.size).toBeGreaterThan(0);
    if (font.id === 'manrope') expect(files.has('manrope-cyrillic-ext-wght-normal.woff2')).toBe(true);
    for (const file of files) {
      const original = await readFile(join(root, 'files', file));
      expect(original.toString('ascii', 0, 4)).toBe('wOF2');
      const name = emitted.get(digest(original));
      expect(name, `${font.id}/${file} ausente ou alterado`).toBeDefined();
      expect(css, `${file} sem referência no CSS emitido`).toContain(name);
    }
  }
}, 30000);
