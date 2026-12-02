import { spawn } from 'node:child_process';
import { createServer } from 'vite';
import electron from 'electron';

await import('./build-electron.mjs');
const server = await createServer();
let child;
let closing = false;
async function close(code = 0) {
  if (closing) return;
  closing = true;
  child?.kill('SIGTERM');
  await server.close();
  process.exitCode = code;
}
try {
  await server.listen();
  server.printUrls();
  child = spawn(electron, ['.', '--dev'], { stdio: 'inherit' });
  child.on('error', (error) => { console.error(error); void close(1); });
  child.on('exit', (code) => { void close(code ?? 1); });
  process.on('SIGINT', () => { void close(); });
  process.on('SIGTERM', () => { void close(); });
} catch (error) {
  console.error(error);
  await close(1);
}
