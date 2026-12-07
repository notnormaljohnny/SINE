import { mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import {
  appUrl,
  bundledResources,
  canNavigate,
  isMicrophoneRequest,
  schemePrivileges,
  webPreferences,
} from '../desktop/security.mjs';

it('povoluje jen zabezpečený origin aplikace a izolovaný renderer', () => {
  expect(schemePrivileges).toMatchObject({ standard: true, secure: true });
  expect(schemePrivileges).not.toHaveProperty('bypassCSP', true);
  expect(webPreferences).toMatchObject({
    nodeIntegration: false,
    contextIsolation: true,
    sandbox: true,
    webSecurity: true,
  });
  expect(canNavigate(appUrl, appUrl)).toBe(true);
  for (const url of [
    'app://sine.evil/',
    'app://user@sine/',
    'https://sine/',
    'file:///index.html',
    'app://sine/pcm-recorder.js',
  ]) {
    expect(canNavigate(url, appUrl)).toBe(false);
  }
  const mainFrame = {
    isMainFrame: true,
    requestingUrl: appUrl,
    mediaTypes: ['audio'],
  };
  expect(isMicrophoneRequest('media', mainFrame, appUrl)).toBe(true);
  expect(
    isMicrophoneRequest('media', { ...mainFrame, isMainFrame: false }, appUrl),
  ).toBe(false);
  expect(
    isMicrophoneRequest(
      'media',
      { ...mainFrame, mediaTypes: ['audio', 'video'] },
      appUrl,
    ),
  ).toBe(false);
  expect(
    isMicrophoneRequest(
      'media',
      { ...mainFrame, requestingUrl: 'https://sine/' },
      appUrl,
    ),
  ).toBe(false);
  expect(isMicrophoneRequest('display-capture', mainFrame, appUrl)).toBe(false);
});

it('servíruje lokální HTML a AudioWorklet s CSP a odmítá ostatní soubory', async () => {
  const dist = await mkdtemp(join(tmpdir(), 'sine-protocol-'));
  try {
    await writeFile(join(dist, 'index.html'), '<title>SINE</title>');
    await writeFile(
      join(dist, 'pcm-recorder.js'),
      'registerProcessor("sine", Processor);',
    );
    await symlink('../outside.txt', join(dist, 'escape.txt'));
    const handle = await bundledResources(dist);
    const page = await handle(new Request(appUrl));
    expect(await page.text()).toContain('SINE');
    expect(page.headers.get('Content-Security-Policy')).toContain(
      "script-src 'self'",
    );
    const worklet = await handle(new Request(appUrl + 'pcm-recorder.js'));
    expect(worklet.headers.get('Content-Type')).toMatch(/javascript/);
    expect(await worklet.text()).toContain('registerProcessor');
    for (const path of [
      'escape.txt',
      'outside.txt',
      '%2e%2e%2foutside.txt',
      'foo%5c..%5coutside.txt',
      '%ZZ',
    ]) {
      expect((await handle(new Request(appUrl + path))).ok).toBe(false);
    }
    expect((await handle(new Request('app://sine.evil/index.html'))).ok).toBe(
      false,
    );
    expect((await handle(new Request(appUrl, { method: 'POST' }))).status).toBe(
      405,
    );
  } finally {
    await rm(dist, { recursive: true, force: true });
  }
});
