import assert from 'node:assert/strict';
import { chromium, firefox, webkit } from '@playwright/test';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { startWebServer } from './web-server.mjs';

const browsers = { chromium, firefox, webkit };
const requested = process.argv.slice(2);
const engines = requested.length
  ? requested
  : [...Object.keys(browsers), 'update', 'https'];
const button = (page, name) => page.getByRole('button', { name, exact: true });
const selectSection = (page, position) =>
  page
    .locator('.course-position button')
    .nth(position - 1)
    .click();
const click = (page, name) => button(page, name).click();
const ready = (page) =>
  page.locator('[data-offline=ready]').waitFor({ timeout: 20000 });

async function useTool(page, title) {
  await click(page, 'Laboratoř');
  await page.getByRole('tab', { name: title }).click();
}

async function installSyntheticMicrophone(page, fallback = false) {
  await page.evaluate((fallback) => {
    window.sineCaptured = {
      stops: 0,
      streams: 0,
      mime: null,
      ready: false,
      closed: false,
    };
    window.sineWorklet ??= window.AudioWorkletNode;
    window.sineMediaRecorder ??= window.MediaRecorder;
    window.AudioWorkletNode = fallback ? undefined : window.sineWorklet;
    window.MediaRecorder = fallback
      ? new Proxy(window.sineMediaRecorder, {
          construct(target, args) {
            const recorder = new target(...args);
            recorder.addEventListener(
              'start',
              () => {
                window.sineCaptured.mime = recorder.mimeType;
              },
              { once: true },
            );
            return recorder;
          },
        })
      : undefined;
    // The test input starts from its own trusted gesture. It is not a second
    // audio-context activation inside SINE's click handler (which is unreliable
    // on some headless WebKit runs). Only SINE's getUserMedia call hands it over.
    const trigger = document.createElement('button');
    trigger.id = 'sine-test-input';
    trigger.textContent = 'Připravit syntetický testovací vstup';
    trigger.style.cssText = 'position:fixed;bottom:0;left:0;z-index:10000';
    document.body.append(trigger);
    trigger.addEventListener(
      'click',
      async () => {
        const ctx = new AudioContext();
        const oscillator = ctx.createOscillator();
        oscillator.frequency.value = 440;
        const gain = ctx.createGain();
        gain.gain.value = 0.1;
        const destination = ctx.createMediaStreamDestination();
        oscillator.connect(gain).connect(destination);
        oscillator.start();
        const [track] = destination.stream.getAudioTracks();
        const originalStop = track.stop.bind(track);
        window.sineCaptured.track = track;
        track.stop = () => {
          if (window.sineCaptured.stops) return;
          window.sineCaptured.stops++;
          originalStop();
          oscillator.stop();
          void ctx.close().then(() => {
            window.sineCaptured.closed = true;
          });
        };
        await ctx.resume();
        window.sineMediaDevices ??= navigator.mediaDevices;
        window.sineMediaDevices.getUserMedia = async () => {
          window.sineCaptured.streams++;
          return destination.stream;
        };
        window.sineCaptured.ready = true;
        trigger.remove();
      },
      { once: true },
    );
  }, fallback);
  await page.locator('#sine-test-input').click();
  await page.waitForFunction(() => window.sineCaptured.ready, undefined, {
    timeout: 12000,
  });
}

async function recordLaboratory(page, fallback = false) {
  await useTool(page, 'Nahrávání a spektrum');
  await installSyntheticMicrophone(page, fallback);
  await page.locator('#recorder .recorder-controls button').first().click();
  try {
    await page.locator('#recorder progress').waitFor({ timeout: 12000 });
  } catch (error) {
    console.error(
      'Nedostupný záznam:',
      await page.locator('#recorder').innerText(),
      await page.evaluate(() => ({
        hidden: document.hidden,
        captures: window.sineCaptured,
        worklet: typeof AudioWorkletNode,
      })),
    );
    throw error;
  }
  await page.waitForFunction(
    () => {
      const progress = document.querySelector('#recorder progress');
      return progress && progress.value <= progress.max - 0.5;
    },
    undefined,
    { timeout: 15000 },
  );
  await page
    .locator('#recorder .recorder-controls button')
    .filter({ hasText: /Zastavit nahrávání/ })
    .click();
  await page.locator('#recorder .signal-details').waitFor({ timeout: 15000 });
  await page.waitForFunction(
    () =>
      window.sineCaptured.stops === 1 &&
      window.sineCaptured.closed &&
      window.sineCaptured.track.readyState === 'ended',
  );
  assert.match(
    await page.locator('#recorder .signal-details').textContent(),
    /Počet kanálů1/,
  );
  await page.waitForFunction(
    () =>
      !document
        .querySelector('#recorder [aria-live=polite]')
        ?.textContent?.includes('Aktualizuji'),
  );
  const duration = await page
    .locator('#recorder .signal-details dd')
    .first()
    .textContent();
  const seconds = Number(duration.replace(/[^0-9,.-]/g, '').replace(',', '.'));
  assert.ok(seconds >= 0.1 && seconds <= 10, duration);
  const mime = await page.evaluate(() => window.sineCaptured.mime);
  if (fallback) assert.ok(mime, 'MediaRecorder nenahlásil skutečný formát.');
  console.log(
    `  ${fallback ? 'MediaRecorder ' + mime : 'AudioWorklet PCM'}: ${duration}, stop streamu 1`,
  );
  return duration;
}

async function verifyUnavailableFallback(page) {
  await page.evaluate(() => {
    window.sineUnsupportedRequests = 0;
    window.AudioWorkletNode = undefined;
    window.MediaRecorder = undefined;
    window.sineMediaDevices.getUserMedia = async () => {
      window.sineUnsupportedRequests++;
      throw new Error('Unsupported path must not request the input');
    };
  });
  await page.locator('#recorder .recorder-controls button').first().click();
  const error = page.locator('#recorder [role=alert]');
  await error.waitFor();
  assert.match(
    await error.textContent(),
    /nepodporuje potřebná zvuková rozhraní/,
  );
  assert.equal(await page.evaluate(() => window.sineUnsupportedRequests), 0);
  await page.locator('#recorder .signal-details').waitFor();
}

async function visitCourse(page) {
  await click(page, 'Výuka');
  const titles = await page
    .locator('.education-lessons button')
    .allTextContents();
  assert.equal(titles.length, 8);
  let total = 0;
  for (const [lessonIndex, title] of titles.entries()) {
    await click(page, title);
    const count = await page.locator('.course-position button').count();
    total += count;
    let completed = 0;
    for (let part = 1; part <= count; part++) {
      await selectSection(page, part);
      assert.equal(
        await page
          .locator('.course-position button[aria-current=step]')
          .textContent(),
        String(part),
      );
      assert.equal(
        await page.locator('.course-position li[data-completed=true]').count(),
        completed,
      );
      if (lessonIndex === 0 && part === 3) {
        const slider = page
          .locator('.interactive-lesson input[type=range]')
          .first();
        await slider.fill('25');
        await click(page, 'Ověřit výsledek');
        assert.match(
          await page.locator('.course-task [role=status]').textContent(),
          /Úkol splněn/,
        );
        completed++;
      }
    }
    await selectSection(page, count);
    await click(page, 'Spustit kvíz');
    for (let question = 0; question < 4; question++) {
      await page.locator('.course-quiz input').first().check();
      await click(page, 'Potvrdit odpověď');
      await click(page, question === 3 ? 'Zobrazit výsledek' : 'Další otázka');
    }
    await click(page, 'Zpět na výukovou cestu');
  }
  assert.equal(total, 51);
  assert.equal(
    await page
      .locator('.education-module progress')
      .evaluate((progress) => progress.value),
    8,
  );
  console.log('  osm lekcí, 51 segmentů, 32 otázek a praktický úkol');
}

async function testEngine(engine) {
  const profile = await mkdtemp(join(tmpdir(), 'sine-browser-'));
  const server = await startWebServer();
  const context = await browsers[engine].launchPersistentContext(profile, {
    headless: true,
    viewport: { width: 900, height: 760 },
  });
  let page = context.pages()[0];
  const errors = [];
  page.on('pageerror', (error) => {
    errors.push(error.message);
    console.error(engine, 'pageerror:', error.message);
  });
  try {
    console.log(`\n${engine} ${context.browser()?.version() ?? ''}`);
    server.setOnline(false);
    await context.setOffline(true);
    await page.goto(server.url).catch(() => undefined);
    assert.equal(await page.locator('.brand').count(), 0);
    server.setOnline(true);
    await context.setOffline(false);
    await page.goto(server.url);
    await ready(page);
    const cache = await page.evaluate(async () => {
      const names = await caches.keys();
      const cache = await caches.open(
        names.find((name) => name.startsWith('sine-web:')),
      );
      return (await cache.keys()).map((request) => request.url);
    });
    for (const file of [
      'index.html',
      'pcm-recorder.js',
      'manifest.webmanifest',
      'icons/icon-192.png',
      'LICENSE',
      'THIRD_PARTY_LICENSES.txt',
    ]) {
      assert.ok(
        cache.some((url) => url.endsWith('/' + file)),
        file,
      );
    }
    assert.ok(cache.some((url) => /\/assets\/.*\.js$/.test(url)));
    console.log(`  offline cache: ${cache.length} souborů`);
    server.setOnline(false);
    await context.setOffline(true);
    await page.reload();
    await ready(page);
    await visitCourse(page);
    await click(page, 'Výuka');
    await click(page, 'Jak počítač zachytí zvuk?');
    await selectSection(page, 6);
    await page.evaluate(() => {
      window.sineMediaDevices = navigator.mediaDevices;
      window.sineMediaDevices.getUserMedia = async () => {
        throw new DOMException('denied', 'NotAllowedError');
      };
    });
    await click(page, 'Nahrát ukázku');
    await page.locator('.course-capture [role=alert]').waitFor();
    await click(page, 'Zobrazit spektrum');
    assert.match(
      await page.locator('.interactive-lesson').textContent(),
      /Syntetická ukázka/,
    );
    await click(page, 'Přehrát ukázku');
    await page
      .getByRole('button', { name: 'Zastavit přehrávání', exact: true })
      .waitFor();
    await selectSection(page, 5);
    await useTool(page, 'Fyzika zvuku');
    assert.ok((await page.locator('#physics canvas').count()) >= 2);
    await useTool(page, 'Skládání vln');
    assert.ok(
      (await page.locator('#synthesis canvas').count()) +
        (await page.locator('#synthesis svg').count()) >
        0,
    );
    await recordLaboratory(page);
    await page.getByRole('tab', { name: 'Fourierův rozklad' }).click();
    assert.ok(
      (await page.locator('#fourier canvas').count()) +
        (await page.locator('#fourier svg').count()) >
        0,
    );
    await useTool(page, 'Nahrávání a spektrum');
    await page.locator('.spectrum .analysis-controls input').first().check();
    assert.equal(await page.locator('.eq-point').count(), 3);
    const fallbackAvailable = await page.evaluate(
      () => typeof window.sineMediaRecorder === 'function',
    );
    if (fallbackAvailable) await recordLaboratory(page, true);
    else
      console.log(
        '  MediaRecorder není v tomto enginu dostupný; ověřuji srozumitelnou chybu bez požadavku na mikrofon.',
      );
    await verifyUnavailableFallback(page);
    await installSyntheticMicrophone(page);
    await page.locator('#recorder .recorder-controls button').first().click();
    await page.locator('#recorder progress').waitFor();
    await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    await page.waitForFunction(
      () =>
        window.sineCaptured.stops === 1 &&
        window.sineCaptured.closed &&
        window.sineCaptured.track.readyState === 'ended',
    );
    await click(page, 'Nastavení');
    await page.getByRole('radio', { name: 'Světlý režim' }).check();
    // On Linux Firefox closing the final tab also tears down its browser
    // window. Open an empty tab first, then close the application tab.
    const reopened = await context.newPage();
    await page.close();
    page = reopened;
    await page.goto(server.url);
    await ready(page);
    assert.equal(
      await page
        .locator('.overview progress')
        .evaluate((progress) => progress.value),
      8,
    );
    assert.equal(
      await page.locator('html').getAttribute('data-theme'),
      'light',
    );
    await useTool(page, 'Nahrávání a spektrum');
    await page.locator('#recorder .signal-details').waitFor();
    assert.deepEqual(errors, []);
    console.log(
      '  offline reload, druhé otevření, motiv, data, odmítnutí mikrofonu, zvuk a nástroje prošly',
    );
  } finally {
    await context.close();
    await server.close();
    await rm(profile, { recursive: true, force: true });
  }
}

async function updateTest() {
  const output = await mkdtemp(join(tmpdir(), 'sine-web-update-'));
  const profile = await mkdtemp(join(tmpdir(), 'sine-web-update-profile-'));
  let current = 'dist';
  let context;
  const server = await startWebServer({ directory: () => current });
  try {
    execFileSync(
      process.execPath,
      [
        'node_modules/vite/bin/vite.js',
        'build',
        '--base',
        '/SINE/',
        '--outDir',
        output,
      ],
      { stdio: 'inherit' },
    );
    context = await chromium.launchPersistentContext(profile, {
      headless: true,
    });
    let page = context.pages()[0];
    await page.goto(server.url);
    await ready(page);
    const first = await page
      .locator('meta[name=sine-build]')
      .getAttribute('content');
    await click(page, 'Výuka');
    await click(page, 'Co je vlastně zvuk?');
    await selectSection(page, 5);
    const progress = await page.evaluate(() =>
      localStorage.getItem('sine.education.progress.v1'),
    );
    const duration = await recordLaboratory(page);
    await click(page, 'Výuka');
    current = output;
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      await registration.update();
    });
    await page.waitForFunction(async () =>
      Boolean((await navigator.serviceWorker.getRegistration())?.waiting),
    );
    assert.equal(
      await page.locator('meta[name=sine-build]').getAttribute('content'),
      first,
    );
    assert.equal(
      await page
        .locator('.course-position button[aria-current=step]')
        .textContent(),
      '5',
    );
    const oldAssetStatus = await page.evaluate(async (first) => {
      const [name] = (await caches.keys()).filter((key) => key.endsWith(first));
      const cache = await caches.open(name);
      const oldIndex = new URL('index.html', document.baseURI);
      await cache.delete(oldIndex);
      return (await fetch(oldIndex)).status;
    }, first);
    assert.equal(
      oldAssetStatus,
      503,
      'Starý worker nesmí přijmout nový index s jinou integritou.',
    );
    await click(page, 'Přehled');
    await page
      .getByText('Nová verze je připravena.', { exact: false })
      .waitFor();
    await page.close();
    // Keep the browser running with zero controlled tabs while the standard
    // service-worker lifecycle activates the already installed update.
    await new Promise((resolve) => setTimeout(resolve, 500));
    page = await context.newPage();
    await page.goto(server.url);
    await ready(page);
    const second = await page
      .locator('meta[name=sine-build]')
      .getAttribute('content');
    assert.notEqual(first, second);
    assert.equal(
      await page.evaluate(() =>
        localStorage.getItem('sine.education.progress.v1'),
      ),
      progress,
    );
    await page.getByRole('button', { name: /Pokračovat v lekci/ }).click();
    assert.equal(
      await page
        .locator('.course-position button[aria-current=step]')
        .textContent(),
      '5',
    );
    await useTool(page, 'Nahrávání a spektrum');
    await page.locator('#recorder .signal-details').waitFor();
    assert.equal(
      await page.locator('#recorder .signal-details dd').first().textContent(),
      duration,
    );
    const names = await page.evaluate(() => caches.keys());
    assert.equal(
      names.filter((name) => name.startsWith('sine-web:')).length,
      1,
    );
    server.setOnline(false);
    await context.setOffline(true);
    await page.reload();
    await ready(page);
    assert.equal(
      await page.locator('meta[name=sine-build]').getAttribute('content'),
      second,
    );
    await page.evaluate(async () => {
      const [name] = (await caches.keys()).filter((key) =>
        key.startsWith('sine-web:'),
      );
      const cache = await caches.open(name);
      await cache.delete(new URL('icons/icon-192.png', document.baseURI));
      window.dispatchEvent(new Event('offline'));
    });
    await page.locator('[data-offline=failed]').waitFor();
    server.setOnline(true);
    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await ready(page);
    assert.equal(
      await page.evaluate(() =>
        localStorage.getItem('sine.education.progress.v1'),
      ),
      progress,
    );
    console.log(
      'Výpadek části cache byl správně označen, po připojení byla ověřená ikona obnovena.',
    );
    console.log(
      'Dva samostatné produkční buildy: waiting, přechod po zavření, data, jediná cache a offline reload ověřeny.',
    );
  } finally {
    await context?.close();
    await server.close();
    await rm(profile, { recursive: true, force: true });
    await rm(output, { recursive: true, force: true });
  }
}

async function httpsTest() {
  const temp = await mkdtemp(join(tmpdir(), 'sine-web-tls-'));
  const key = join(temp, 'key.pem');
  const cert = join(temp, 'cert.pem');
  execFileSync(
    'openssl',
    [
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-days',
      '1',
      '-subj',
      '/CN=localhost',
      '-addext',
      'subjectAltName=DNS:localhost,IP:127.0.0.1',
      '-keyout',
      key,
      '-out',
      cert,
    ],
    { stdio: 'ignore' },
  );
  const server = await startWebServer({
    mount: '/',
    tls: { key: await readFile(key), cert: await readFile(cert) },
  });
  const browser = await chromium.launch({
    args: ['--ignore-certificate-errors'],
  });
  try {
    const context = await browser.newContext({ ignoreHTTPSErrors: true });
    const page = await context.newPage();
    await page.goto(server.url);
    await ready(page);
    assert.equal(await page.evaluate(() => isSecureContext), true);
    assert.match(page.url(), /^https:/);
    await recordLaboratory(page);
    console.log(
      'Lokální HTTPS s testovacím certifikátem, kořenová base URL a AudioWorklet ověřeny.',
    );
  } finally {
    await browser.close();
    await server.close();
    await rm(temp, { recursive: true, force: true });
  }
}

for (const name of engines) {
  if (name === 'update') await updateTest();
  else if (name === 'https') await httpsTest();
  else {
    assert.ok(browsers[name], name);
    await testEngine(name);
  }
}
