import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

it('obsahuje úplná licenční oznámení a ověřitelnou offline distribuci v produkčním balíku', async () => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const output = mkdtempSync(join(tmpdir(), 'sine-license-test-'));
  const read = (...path: string[]) => readFileSync(join(...path), 'utf8');
  try {
    execFileSync(
      process.execPath,
      ['node_modules/vite/bin/vite.js', 'build', '--outDir', output],
      {
        cwd: root,
        env: { ...process.env, NODE_ENV: 'production' },
        stdio: 'pipe',
      },
    );
    expect(
      execFileSync(process.execPath, ['scripts/verify-web.mjs', output], {
        cwd: root,
        encoding: 'utf8',
      }),
    ).toContain('Ověřen webový artefakt');
    expect(read(output, 'LICENSE')).toBe(read(root, 'LICENSE'));
    const notices = read(output, 'THIRD_PARTY_LICENSES.txt');
    const included = [...notices.matchAll(/^([\w.-]+) \S+ — MIT$/gm)].map(
      (match) => match[1],
    );
    expect(included).toEqual([
      'fft.js',
      'react',
      'react-dom',
      'rolldown',
      'scheduler',
      'vite',
    ]);
    for (const name of ['react', 'react-dom', 'scheduler', 'rolldown']) {
      expect(notices).toContain(
        read(root, 'node_modules', name, 'LICENSE').trim(),
      );
    }
    const fftNotice = read(root, 'node_modules/fft.js/README.md')
      .split('#### LICENSE')[1]
      .trim();
    expect(notices).toContain(fftNotice);
    const viteNotice = read(root, 'node_modules/vite/LICENSE.md')
      .split('# Licenses of bundled dependencies')[0]
      .trim();
    expect(notices).toContain(viteNotice);
    expect(notices).toContain(
      read(root, 'licenses/rolldown-runtime-attributions.txt').trim(),
    );
  } finally {
    rmSync(output, { recursive: true, force: true });
  }
});
