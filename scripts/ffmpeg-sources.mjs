import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const ffmpeg = '9db86ce5b5b454dfc96c435f9f0723012980c37f';
const chromium = '1a2e4e6fe632976b81792a677a258fff32de7c05';
const electron = '5be310e6f2e0fe786f6496fb7cfbf113f99c8139';
const gitiles = 'https://chromium.googlesource.com/chromium';
const inputs = [
  [
    'ffmpeg.tar.gz',
    `${gitiles}/third_party/ffmpeg/+archive/${ffmpeg}.tar.gz`,
    '00bc68ed3a4a974f34ebcdf4d6f5d781c1498a6bf7982c381c72edf9c8df8415',
  ],
  [
    'electron-source.tar.gz',
    `https://codeload.github.com/electron/electron/tar.gz/${electron}`,
    'fd0965ad04c7ba2389a8886430fd31c19a17649aac18b01095b518c2bafbab54',
  ],
  [
    'opus.tar.gz',
    `${gitiles}/src/+archive/${chromium}/third_party/opus.tar.gz`,
    '44731f41ea6beddaf7302bf148906c350cee8a92c1f9f04ed7db897854a2178f',
  ],
  [
    'chromium-build.tar.gz',
    `${gitiles}/src/+archive/${chromium}/build.tar.gz`,
    '756e80aa4a2d53651d3f10740fe0eb3237d68a472b0d7f41ed4512a25cb6e67e',
  ],
  [
    'chromium-DEPS',
    `https://raw.githubusercontent.com/chromium/chromium/${chromium}/DEPS`,
    '57eae1aba8cb06a08cb459f13c7d60da4b875bb1c0150ac8209a04eb89b84718',
  ],
];
const notice = 'licenses/FFMPEG_SOURCE_NOTICE.txt';
const archiveName = 'FFMPEG_SOURCE.tar';
const lgplName = 'FFMPEG_LGPL-2.1.txt';

const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const readArchive = (archive, path) =>
  execFileSync('tar', ['-xOf', archive, path], { maxBuffer: 32 * 1024 * 1024 });
export const libraryPath = join(
  'Contents',
  'Frameworks',
  'Electron Framework.framework',
  'Versions',
  'A',
  'Libraries',
  'libffmpeg.dylib',
);

export async function assertOfficialFFmpeg(dylib, electronVersion, arch) {
  assert.equal(
    electronVersion,
    '45.6.1',
    'Neověřená verze Electronu pro FFmpeg.',
  );
  assert.equal(arch, 'arm64', 'Zdrojová sada je ověřena pro macOS arm64.');
  assert.equal(
    sha256(await readFile(dylib)),
    '69293fe1de3c4dcb03790ca82646887298e5be803c8285a7863d4550b4884e18',
    'Binárka FFmpegu neodpovídá ověřenému Electronu.',
  );
}

export async function createFFmpegSourceKit(notices, temp) {
  const sources = join(temp, 'sources');
  const checkout = join(temp, 'ffmpeg');
  const electronTree = join(temp, 'electron');
  await Promise.all([mkdir(sources), mkdir(checkout), mkdir(electronTree)]);
  const cache = process.env.SINE_FFMPEG_SOURCE_CACHE;
  await Promise.all(
    inputs.map(async ([name, url, expected]) => {
      const path = join(sources, name);
      if (cache) await copyFile(resolve(cache, name), path);
      else
        execFileSync('curl', [
          '-fsSL',
          '--retry',
          '2',
          '--max-time',
          '180',
          url,
          '-o',
          path,
        ]);
      assert.equal(
        sha256(await readFile(path)),
        expected,
        `Neodpovídající zdroj ${name}.`,
      );
    }),
  );

  const deps = await readFile(join(sources, 'chromium-DEPS'), 'utf8');
  assert.match(deps, new RegExp(`'ffmpeg_revision': '${ffmpeg}'`));
  execFileSync('tar', ['-xf', join(sources, 'ffmpeg.tar.gz'), '-C', checkout]);
  execFileSync('tar', [
    '-xf',
    join(sources, 'electron-source.tar.gz'),
    '-C',
    electronTree,
    '--strip-components',
    '1',
  ]);
  const patches = join(electronTree, 'patches', 'ffmpeg');
  const order = (await readFile(join(patches, '.patches'), 'utf8'))
    .trim()
    .split('\n');
  assert.equal(order.length, 5);
  for (const patch of order)
    execFileSync('git', ['-C', checkout, 'apply', join(patches, patch)]);
  const configRoot = join(
    checkout,
    'chromium',
    'config',
    'Chrome',
    'mac',
    'arm64',
  );
  const config = await readFile(join(configRoot, 'config.h'), 'utf8');
  for (const flag of ['GPL', 'NONFREE', 'VERSION3'])
    assert.match(config, new RegExp(`^#define CONFIG_${flag} 0$`, 'm'));
  assert.match(
    await readFile(join(configRoot, 'libavutil', 'ffversion.h'), 'utf8'),
    /git-2026-08-25-e5441fe421/,
  );
  await copyFile(join(checkout, 'COPYING.LGPLv2.1'), join(notices, lgplName));
  await copyFile(notice, join(notices, 'FFMPEG_SOURCE_NOTICE.txt'));
  await writeFile(
    join(sources, 'SHA256SUMS'),
    inputs.map(([name, , hash]) => `${hash}  ${name}\n`).join(''),
  );
  execFileSync('tar', [
    '-cf',
    join(notices, archiveName),
    '-C',
    sources,
    ...inputs.map(([name]) => name),
    'SHA256SUMS',
  ]);
}

export async function verifyFFmpegDistribution(app, notices) {
  const dylib = join(app, libraryPath);
  const bytes = await readFile(dylib);
  assert.ok(bytes.includes('git-2026-08-25-e5441fe421'));
  assert.ok(bytes.includes('libavcodec license: LGPL version 2.1 or later'));
  // Code signing changes the file's metadata. Compare the actual text section
  // with the stock Electron binary instead of expecting its ZIP hash here.
  const text = execFileSync(
    '/usr/bin/otool',
    ['-X', '-s', '__TEXT', '__text', dylib],
    { maxBuffer: 12 * 1024 * 1024 },
  );
  assert.equal(
    sha256(text),
    '937dd357c58e1d5a3ce351c81b05c9dc39dcebfc5a5e21d8b788ddbe0b455215',
  );
  const archive = join(notices, archiveName);
  for (const [name, , hash] of inputs)
    assert.equal(
      sha256(readArchive(archive, name)),
      hash,
      `Poškozené oznámení nebo zdroj ${name}.`,
    );
  assert.deepEqual(
    await readFile(join(notices, 'FFMPEG_SOURCE_NOTICE.txt')),
    await readFile(notice),
  );
  assert.equal(
    sha256(await readFile(join(notices, lgplName))),
    '246041b6ecf9bc32d718a62c57877c78b5eb397b6467e74ed7ae2626ab189c30',
  );
}
