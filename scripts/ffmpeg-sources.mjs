import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ffmpeg = '9db86ce5b5b454dfc96c435f9f0723012980c37f';
const chromium = '1a2e4e6fe632976b81792a677a258fff32de7c05';
const electron = '5be310e6f2e0fe786f6496fb7cfbf113f99c8139';
const gitiles = 'https://chromium.googlesource.com/chromium';
const inputs = [
  [
    'ffmpeg.tar.gz',
    `${gitiles}/third_party/ffmpeg/+archive/${ffmpeg}.tar.gz`,
    '92494155280ad804b8f3da29425fb0b32b6c27e4',
  ],
  [
    'electron-source.tar.gz',
    `https://codeload.github.com/electron/electron/tar.gz/${electron}`,
    'fd0965ad04c7ba2389a8886430fd31c19a17649aac18b01095b518c2bafbab54',
  ],
  [
    'opus.tar.gz',
    `${gitiles}/src/+archive/${chromium}/third_party/opus.tar.gz`,
    '4b02723565af08f67e76c7b55fc7d1ece1b3b1ba',
  ],
  [
    'chromium-build.tar.gz',
    `${gitiles}/src/+archive/${chromium}/build.tar.gz`,
    '814338fcb703b6bbd44e589168517896862fe17a',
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

// Gitiles TAR metadata can differ across downloads of the very same revision.
// Verify tracked file contents and modes against the published Git tree.
async function verifySource(path, directory, expected) {
  const name = path.split('/').at(-1);
  if (expected.length === 64) {
    assert.equal(
      sha256(await readFile(path)),
      expected,
      `Neodpovídající zdroj ${name}.`,
    );
    return;
  }
  await mkdir(directory);
  execFileSync('tar', ['-xf', path, '-C', directory]);
  const env = {
    PATH: process.env.PATH,
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_ATTR_NOSYSTEM: '1',
  };
  // Keep the Git metadata outside the extracted tree.
  const args = ['--git-dir', directory + '.git', '--work-tree', directory];
  execFileSync('git', [...args, 'init', '--quiet', '--object-format=sha1'], {
    env,
  });
  execFileSync(
    'git',
    [
      ...args,
      '-c',
      'core.filemode=true',
      '-c',
      'core.autocrlf=false',
      'add',
      '-f',
      '-A',
    ],
    { env, cwd: directory },
  );
  assert.equal(
    execFileSync('git', [...args, 'write-tree'], {
      env,
      encoding: 'utf8',
    }).trim(),
    expected,
    `Obsah ${name} neodpovídá připnutému Git stromu.`,
  );
}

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

function downloadSource(url, path) {
  const candidates = url.startsWith(`${gitiles}/`)
    ? [url, url.replace('/+archive/', '.git/+archive/'), `${url}?format=tar.gz`]
    : [url];

  // Gitiles can return a cached 503 for just one spelling of an archive URL.
  // Every spelling requests the same revision and is checked by verifySource.
  for (const [index, candidate] of candidates.entries()) {
    try {
      execFileSync('curl', [
        '-fsSL',
        '--retry',
        candidates.length === 1 ? '4' : '2',
        '--max-time',
        '180',
        candidate,
        '-o',
        path,
      ]);
      return;
    } catch (error) {
      if (index === candidates.length - 1) throw error;
      console.warn(
        `Zkouším další adresu Gitiles pro ${path.split('/').at(-1)}.`,
      );
    }
  }
}

// CI can fetch the inputs on Linux and pass them to the macOS packager.
export async function cacheFFmpegSources(directory) {
  await mkdir(directory, { recursive: true });
  for (const [name, url] of inputs) downloadSource(url, join(directory, name));
}

export async function createFFmpegSourceKit(notices, temp) {
  const sources = join(temp, 'sources');
  const checkout = join(temp, 'ffmpeg');
  const electronTree = join(temp, 'electron');
  await Promise.all([mkdir(sources), mkdir(electronTree)]);
  const cache = process.env.SINE_FFMPEG_SOURCE_CACHE;
  const sums = await Promise.all(
    inputs.map(async ([name, url, expected], index) => {
      const path = join(sources, name);
      if (cache) await copyFile(resolve(cache, name), path);
      else downloadSource(url, path);
      await verifySource(
        path,
        index === 0 ? checkout : join(temp, `source-${index}`),
        expected,
      );
      return `${sha256(await readFile(path))}  ${name}\n`;
    }),
  );

  const deps = await readFile(join(sources, 'chromium-DEPS'), 'utf8');
  assert.match(deps, new RegExp(`'ffmpeg_revision': '${ffmpeg}'`));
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
  await writeFile(join(sources, 'SHA256SUMS'), sums.join(''));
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
  const temp = await mkdtemp(join(tmpdir(), 'sine-verify-ffmpeg-'));
  try {
    const sums = [];
    for (const [index, [name, , expected]] of inputs.entries()) {
      const data = readArchive(archive, name);
      sums.push(`${sha256(data)}  ${name}\n`);
      const path = join(temp, name);
      await writeFile(path, data);
      await verifySource(path, join(temp, `source-${index}`), expected);
    }
    assert.equal(
      readArchive(archive, 'SHA256SUMS').toString('utf8'),
      sums.join(''),
    );
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
  assert.deepEqual(
    await readFile(join(notices, 'FFMPEG_SOURCE_NOTICE.txt')),
    await readFile(notice),
  );
  assert.equal(
    sha256(await readFile(join(notices, lgplName))),
    '246041b6ecf9bc32d718a62c57877c78b5eb397b6467e74ed7ae2626ab189c30',
  );
}
