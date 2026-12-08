import { execFileSync } from 'node:child_process';
import {
  copyFile,
  cp,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { packager } from '@electron/packager';
import { appId } from '../desktop/security.mjs';

import {
  assertOfficialFFmpeg,
  createFFmpegSourceKit,
  libraryPath,
} from './ffmpeg-sources.mjs';

if (process.platform !== 'darwin') {
  throw new Error('Toto sestavení SINE je určeno pro macOS.');
}

const manifest = JSON.parse(await readFile('package.json', 'utf8'));
const checksums = JSON.parse(
  await readFile('node_modules/electron/checksums.json', 'utf8'),
);
const temp = await mkdtemp(join(tmpdir(), 'sine-package-'));
const stage = join(temp, 'stage');
const notices = join(temp, 'licenses');
const out = resolve('release');

try {
  await mkdir(stage);
  await mkdir(notices);
  await cp('desktop', join(stage, 'desktop'), { recursive: true });
  await cp('dist', join(stage, 'dist'), { recursive: true });
  const { name, productName, type, version, main, license } = manifest;
  await writeFile(
    join(stage, 'package.json'),
    JSON.stringify({ name, productName, type, version, main, license }),
  );
  await copyFile('LICENSE', join(notices, 'LICENSE'));
  await copyFile(
    'dist/THIRD_PARTY_LICENSES.txt',
    join(notices, 'THIRD_PARTY_LICENSES.txt'),
  );

  await createFFmpegSourceKit(notices, temp);

  const [folder] = await packager({
    dir: stage,
    out,
    name: productName,
    appBundleId: appId,
    appVersion: version,
    appCategoryType: 'public.app-category.education',
    electronVersion: manifest.devDependencies.electron,
    download: { cacheRoot: process.env.electron_config_cache, checksums },
    platform: 'darwin',
    arch: process.arch,
    overwrite: true,
    asar: true,
    extraResource: notices,
    afterExtract: [
      async ({ buildPath, electronVersion, arch }) => {
        await assertOfficialFFmpeg(
          join(buildPath, 'Electron.app', libraryPath),
          electronVersion,
          arch,
        );
        await copyFile(
          join(buildPath, 'LICENSE'),
          join(notices, 'ELECTRON_LICENSE'),
        );
        await copyFile(
          join(buildPath, 'LICENSES.chromium.html'),
          join(notices, 'LICENSES.chromium.html'),
        );
      },
    ],
    extendInfo: {
      NSMicrophoneUsageDescription:
        'SINE používá mikrofon k místnímu záznamu zvuku pro výuku akustiky.',
    },
    osxSign: {
      identity: '-',
      identityValidation: false,
      preAutoEntitlements: false,
      continueOnError: false,
      // Local ad-hoc signatures have no Apple Team ID. Reserve hardened
      // runtime signing for future Developer ID distribution.
      optionsForFile: () => ({ hardenedRuntime: false }),
    },
  });
  const bundledApp = join(folder, 'SINE.app');
  console.log(bundledApp);

  if (process.argv.includes('--dmg')) {
    const disk = join(out, `SINE-${version}-macos-${process.arch}.dmg`);
    const diskContents = join(temp, 'disk');
    await mkdir(diskContents);
    execFileSync('/usr/bin/ditto', [
      bundledApp,
      join(diskContents, 'SINE.app'),
    ]);
    execFileSync(
      '/usr/bin/hdiutil',
      [
        'create',
        '-ov',
        '-volname',
        'SINE',
        '-srcfolder',
        diskContents,
        '-format',
        'UDZO',
        disk,
      ],
      { stdio: 'inherit' },
    );
    console.log(disk);
  }
} finally {
  await rm(temp, { recursive: true, force: true });
}
