import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';

export async function verifyWeb(directory = 'dist') {
  async function files(path = '') {
    const entries = await readdir(join(directory, path), {
      withFileTypes: true,
    });
    const nested = await Promise.all(
      entries.map((entry) => {
        const file = path + entry.name;
        assert.ok(entry.isFile() || entry.isDirectory(), file);
        return entry.isDirectory() ? files(file + '/') : [file];
      }),
    );
    return nested.flat().sort();
  }
  const paths = await files();
  assert.ok(
    !paths.some((path) =>
      /(?:^|\/)(?:node_modules|ffmpeg[^/]*|electron[^/]*)(?:\/|$)|\.(?:wasm|dylib|dll|so|exe|node|dmg|zip|tar|asar)$/i.test(
        path,
      ),
    ),
    'Distribuce obsahuje desktopovou binárku nebo WASM.',
  );
  const html = await readFile(join(directory, 'index.html'), 'utf8');
  assert.match(
    html,
    /http-equiv="Content-Security-Policy"[^>]+script-src 'self'/,
  );
  assert.match(html, /manifest\.webmanifest/);
  const manifest = JSON.parse(
    await readFile(join(directory, 'manifest.webmanifest'), 'utf8'),
  );
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.lang, 'cs');
  for (const icon of manifest.icons)
    assert.ok(paths.includes(icon.src), icon.src);
  assert.ok(manifest.icons.some((icon) => icon.purpose === 'maskable'));
  const worker = await readFile(join(directory, 'sw.js'), 'utf8');
  const build = worker.match(/^const BUILD = "([a-f0-9]+)";/m)?.[1];
  assert.ok(build && html.includes(build));
  const assets = JSON.parse(worker.match(/^const ASSETS = (\[.*\]);$/m)[1]);
  assert.deepEqual(
    assets.map((asset) => asset.path).sort(),
    paths.filter(
      (path) => path !== 'sw.js' && !path.split('/').at(-1).startsWith('.'),
    ),
  );
  for (const { path, integrity } of assets) {
    const hash = createHash('sha256')
      .update(await readFile(join(directory, path)))
      .digest('base64');
    assert.equal(integrity, 'sha256-' + hash, path);
  }
  const notices = await readFile(
    join(directory, 'THIRD_PARTY_LICENSES.txt'),
    'utf8',
  );
  assert.match(notices, /react .*MIT/);
  assert.match(notices, /fft\.js .*MIT/);
  assert.ok(
    (await readFile(join(directory, 'LICENSE'), 'utf8')).includes(
      'MIT License',
    ),
  );
  const sizes = await Promise.all(
    paths.map(async (path) => (await readFile(join(directory, path))).length),
  );
  const bytes = sizes.reduce((a, b) => a + b, 0);
  return { build, files: paths.length, precached: assets.length, bytes };
}

if (process.argv[1]?.endsWith('verify-web.mjs')) {
  console.log(
    'Ověřen webový artefakt, CSP, manifest, integrita offline souborů a licence.',
    await verifyWeb(process.argv[2]),
  );
}
