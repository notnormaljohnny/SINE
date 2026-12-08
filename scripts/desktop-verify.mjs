import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { appId } from '../desktop/security.mjs';
import { verifyFFmpegDistribution } from './ffmpeg-sources.mjs';

const manifest = JSON.parse(await readFile('package.json', 'utf8'));
const app =
  process.argv[2] ?? join('release', `SINE-darwin-${process.arch}`, 'SINE.app');
const plist = join(app, 'Contents', 'Info.plist');
const get = (key) =>
  execFileSync('/usr/libexec/PlistBuddy', ['-c', `Print :${key}`, plist], {
    encoding: 'utf8',
  }).trim();

assert.equal(get('CFBundleIdentifier'), appId);
assert.equal(get('CFBundleName'), 'SINE');
assert.equal(get('CFBundleShortVersionString'), manifest.version);
assert.match(get('NSMicrophoneUsageDescription'), /mikrofon.*záznamu zvuku/);
const notices = join(app, 'Contents', 'Resources', 'licenses');
for (const [file, original] of [
  ['LICENSE', 'LICENSE'],
  ['THIRD_PARTY_LICENSES.txt', 'dist/THIRD_PARTY_LICENSES.txt'],
]) {
  assert.deepEqual(
    await readFile(join(notices, file)),
    await readFile(original),
  );
}
assert.match(
  await readFile(join(notices, 'ELECTRON_LICENSE'), 'utf8'),
  /Copyright.*Electron/i,
);
assert.match(
  await readFile(join(notices, 'LICENSES.chromium.html'), 'utf8'),
  /chromium/i,
);
await verifyFFmpegDistribution(app, notices);
execFileSync('/usr/bin/codesign', ['--verify', '--deep', '--strict', app], {
  stdio: 'inherit',
});
console.log(
  'Ověřeno Info.plist, podpis, distribuční licence a zdroje FFmpegu.',
);
