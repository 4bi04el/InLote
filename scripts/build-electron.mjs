import { mkdir, copyFile } from 'node:fs/promises';
import { build } from 'esbuild';

const common = { bundle: true, platform: 'node', format: 'cjs', target: 'node22', external: ['electron'], logLevel: 'info' };
await build({ ...common, entryPoints: ['electron/main/index.ts'], outfile: 'dist-electron/main.cjs' });
// O preload sandboxed não suporta imports ESM nem require de módulos arbitrários.
await build({ ...common, entryPoints: ['electron/preload/index.ts'], outfile: 'dist-electron/preload.cjs' });

await mkdir('dist-electron/resources', { recursive: true });
await copyFile('src/assets/demo-landscape.png', 'dist-electron/resources/demo-landscape.png');
