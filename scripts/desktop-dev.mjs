import { spawn } from 'node:child_process';
import executable from 'electron';
import { createServer } from 'vite';
import { devUrl } from '../desktop/security.mjs';

const { hostname, port } = new URL(devUrl);
const server = await createServer({
  server: { host: hostname, port: Number(port), strictPort: true },
});
await server.listen();
const electron = spawn(executable, ['.'], {
  env: { ...process.env, SINE_DESKTOP_DEV: '1' },
  stdio: 'inherit',
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => electron.kill(signal));
}
try {
  process.exitCode = await new Promise((resolve, reject) => {
    electron.once('error', reject);
    electron.once('exit', (code) => resolve(code ?? 1));
  });
} finally {
  await server.close();
}
