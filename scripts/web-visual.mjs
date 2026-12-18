import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { startWebServer } from './web-server.mjs';

const output = process.env.SINE_WEB_SCREENSHOTS_DIR;
if (!output) throw new Error('Nastav SINE_WEB_SCREENSHOTS_DIR.');
await mkdir(output, { recursive: true });
const server = await startWebServer();
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 900, height: 900 },
  hasTouch: true,
});
try {
  const page = await context.newPage();
  const external = [];
  page.on('request', (request) => {
    if (!request.url().startsWith(server.url)) external.push(request.url());
  });
  const click = (name) =>
    page.getByRole('button', { name, exact: true }).click();
  const tool = async (title) => {
    await click('Laboratoř');
    await page.getByRole('tab', { name: title }).click();
  };
  const setPart = (part) =>
    page
      .locator('.course-position button')
      .nth(part - 1)
      .click();
  const shots = (width, theme, name) =>
    page.screenshot({
      path: join(output, `${theme}-${width}-${name}.png`),
      fullPage: true,
      animations: 'disabled',
    });
  await page.goto(server.url);
  await page.locator('[data-offline=ready]').waitFor();
  console.log(
    'Místní načtení ms:',
    await page.evaluate(
      () => performance.getEntriesByType('navigation')[0].duration,
    ),
  );
  await tool('Nahrávání a spektrum');
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const ctx = new AudioContext();
      const out = ctx.createMediaStreamDestination();
      const gain = ctx.createGain();
      gain.gain.value = 0.06;
      gain.connect(out);
      const tones = [120, 440, 1400, 6400].map((hz) => {
        const node = ctx.createOscillator();
        node.frequency.value = hz;
        node.connect(gain);
        node.start();
        return node;
      });
      const [track] = out.stream.getAudioTracks();
      const stop = track.stop.bind(track);
      track.stop = () => {
        if (track.readyState === 'ended') return;
        stop();
        tones.forEach((node) => node.stop());
        void ctx.close();
      };
      await ctx.resume();
      return out.stream;
    };
  });
  await click('Spustit nahrávání');
  await page.locator('#recorder progress').waitFor();
  await page.waitForTimeout(900);
  await click('Zastavit nahrávání');
  await page.locator('#recorder .signal-details').waitFor();
  await page.locator('.spectrum .analysis-controls input').first().check();
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException('denied', 'NotAllowedError');
    };
  });
  const widths = [320, 390, 540, 768, 900, 1440, 1920];
  const sample = new Map([
    ['prehled', [320, 1440, 1920]],
    ['kurz', [390, 900]],
    ['lekce', [320, 768, 1440]],
    ['kviz', [390, 900]],
    ['fyzika', [540, 1440]],
    ['rekorder', [390, 900]],
    ['fourier', [768]],
    ['synteza', [540, 1440]],
    ['nastaveni', [320, 900]],
    ['odmitnuti', [390]],
    ['offline', [390, 1440]],
  ]);
  let checks = 0;
  async function inspect(name, theme, width) {
    await page.evaluate(() => scrollTo(0, 0));
    const metrics = await page.evaluate(() => ({
      width: innerWidth,
      scroll: document.documentElement.scrollWidth,
      charts: [...document.querySelectorAll('canvas')]
        .filter((canvas) => canvas.getBoundingClientRect().width > 0)
        .map((canvas) => {
          const bounds = canvas.getBoundingClientRect();
          return [bounds.left, bounds.right, bounds.width, bounds.height];
        }),
    }));
    assert.ok(
      metrics.scroll <= metrics.width + 1,
      `${theme}/${width}/${name}: ${JSON.stringify(metrics)}`,
    );
    for (const [left, right] of metrics.charts)
      assert.ok(
        left >= -1 && right <= metrics.width + 1,
        `${theme}/${width}/${name}: plátno přetéká`,
      );
    checks++;
    if (sample.get(name)?.includes(width)) await shots(width, theme, name);
  }
  for (const theme of ['dark', 'light']) {
    await click('Nastavení');
    await page.locator(`input[name=appearance][value=${theme}]`).check();
    for (const width of widths) {
      await page.setViewportSize({
        width,
        height: width === 768 ? 390 : width < 600 ? 844 : 900,
      });
      await click('Přehled');
      await inspect('prehled', theme, width);
      await click('Výuka');
      const path = page.getByRole('button', {
        name: 'Zpět na výukovou cestu',
        exact: true,
      });
      if (await path.isVisible()) await path.click();
      await inspect('kurz', theme, width);
      await click('Co je vlastně zvuk?');
      await setPart(3);
      await inspect('lekce', theme, width);
      await setPart(8);
      const start = buttonIfVisible('Spustit kvíz');
      if (await start.isVisible()) await start.click();
      await inspect('kviz', theme, width);
      await click('Zpět na výukovou cestu');
      await tool('Fyzika zvuku');
      await inspect('fyzika', theme, width);
      await tool('Nahrávání a spektrum');
      await inspect('rekorder', theme, width);
      await tool('Fourierův rozklad');
      await inspect('fourier', theme, width);
      await tool('Skládání vln');
      await inspect('synteza', theme, width);
      await click('Nastavení');
      await inspect('nastaveni', theme, width);
      if (width === 390) {
        await click('Výuka');
        await click('Jak počítač zachytí zvuk?');
        await setPart(6);
        await click('Nahrát ukázku');
        await page.locator('.course-capture [role=alert]').waitFor();
        await inspect('odmitnuti', theme, width);
        await click('Zpět na výukovou cestu');
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await click('Přehled');
    server.setOnline(false);
    await context.setOffline(true);
    await page.reload();
    await page.locator('[data-offline=ready]').waitFor();
    await inspect('offline', theme, 390);
    await page.setViewportSize({ width: 1440, height: 900 });
    await inspect('offline', theme, 1440);
    server.setOnline(true);
    await context.setOffline(false);
  }
  function buttonIfVisible(name) {
    return page.getByRole('button', { name, exact: true });
  }
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    screen: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  try {
    const phone = await mobile.newPage();
    await phone.goto(server.url);
    await phone.locator('[data-offline=ready]').waitFor();
    await phone.getByRole('button', { name: 'Výuka', exact: true }).tap();
    await phone
      .getByRole('button', { name: 'Co je vlastně zvuk?', exact: true })
      .tap();
    await phone.locator('.course-position button').nth(4).tap();
    assert.equal(
      await phone
        .locator('.course-position button[aria-current=step]')
        .textContent(),
      '5',
    );
    for (const [width, height] of [
      [390, 844],
      [844, 390],
    ]) {
      await phone.setViewportSize({ width, height });
      assert.ok(
        await phone.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await phone.screenshot({
        path: join(output, `mobile-${width}x${height}.png`),
        fullPage: true,
      });
    }
    console.log(
      'Mobilní emulace s dotykem a viewportem meta: 390×844 a 844×390.',
    );
  } finally {
    await mobile.close();
  }
  assert.deepEqual(external, []);
  console.log(
    `Vizuální a rozměrové kontroly: ${checks}; externí runtime požadavky: ${external.length}.`,
  );
} finally {
  await context.close();
  await browser.close();
  await server.close();
}
