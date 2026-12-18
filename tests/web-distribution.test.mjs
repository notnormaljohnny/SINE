import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { startWebServer } from '../scripts/web-server.mjs';

it('servíruje statický build pod /SINE/ bez přesměrování na nesouvisející soubory', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'sine-web-server-'));
  const server = await startWebServer({ directory: () => temp });
  try {
    await writeFile(join(temp, 'index.html'), '<title>SINE</title>');
    await writeFile(
      join(temp, 'pcm-recorder.js'),
      'registerProcessor("sine", Processor);',
    );
    const page = await fetch(server.url);
    expect(await page.text()).toContain('SINE');
    expect(page.headers.get('x-content-type-options')).toBe('nosniff');
    expect(page.headers.get('x-frame-options')).toBe('DENY');
    const worker = await fetch(server.url + 'pcm-recorder.js');
    expect(worker.headers.get('content-type')).toMatch(/javascript/);
    expect(await worker.text()).toContain('registerProcessor');
    expect((await fetch(server.url + 'missing')).status).toBe(404);
    expect((await fetch(server.url + '../index.html')).status).toBe(404);
    expect((await fetch(server.url + '%2e%2e%2findex.html')).status).toBe(404);
    expect((await fetch(server.url, { method: 'POST' })).status).toBe(405);
  } finally {
    await server.close();
    await rm(temp, { recursive: true, force: true });
  }
});
