import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const profile = await mkdtemp(join(tmpdir(), 'sine-smoke-'));
const executable = resolve(
  'release',
  `SINE-darwin-${process.arch}`,
  'SINE.app/Contents/MacOS/SINE',
);
const manifest = JSON.parse(await readFile('package.json', 'utf8'));

async function waitFor(getValue, description) {
  const deadline = Date.now() + 16_000;
  while (Date.now() < deadline) {
    const value = await getValue();
    if (value) return value;
    await delay(100);
  }
  throw new Error(description);
}

async function installEqualizerPointer(evaluate) {
  await evaluate(`(() => {
    const points = () => document.querySelectorAll('.eq-point');
    window.eqPointer = {
      fields: () => Array.from(
        document.querySelectorAll('.eq-settings input[type=number]'),
        (input) => input.valueAsNumber,
      ),
      setField(index, value) {
        const input = document.querySelectorAll('.eq-settings input[type=number]')[index];
        input.focus({ preventScroll: true });
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, String(value));
        input.dispatchEvent(new Event('input', { bubbles: true }));
      },
      hit(index, otherIndex = index) {
        document.querySelector('.spectrum-plot').scrollIntoView({ block: 'center' });
        const rect = points()[index].getBoundingClientRect();
        const other = points()[otherIndex].getBoundingClientRect();
        return [(rect.left + other.right) / 2, (rect.top + other.bottom) / 2];
      },
      begin(x, y, pointerType) {
        const target = document.elementFromPoint(x, y);
        const pointerId = 41;
        let captured = false;
        // The browser chooses the hit target. Synthetic events still need a
        // capture shim because no platform pointer is active.
        const dispatch = (type, dx, dy, buttons) => target.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true, cancelable: true, button: type === 'pointermove' ? -1 : 0,
            buttons, pointerId, isPrimary: true, pointerType, clientX: x + dx, clientY: y + dy,
          }),
        );
        target.setPointerCapture = (id) => { captured = id === pointerId; };
        try {
          dispatch('pointerdown', 0, 0, 1);
          window.eqPointer.dispatch = dispatch;
          return { captured, band: target.dataset.eqBand };
        } finally {
          delete target.setPointerCapture;
        }
      },
    };
  })()`);
}

async function beginEqualizerDrag(
  evaluate,
  index,
  dx,
  dy,
  pointerType = 'mouse',
) {
  const before = await evaluate('window.eqPointer.fields()');
  const drag = await evaluate(
    `window.eqPointer.begin(...window.eqPointer.hit(${index}), '${pointerType}')`,
  );
  assert.equal(drag.band, String(index), 'Hit test nevybral zamýšlený bod.');
  assert.ok(drag.captured, 'Bod nepožádal o zachycení ukazatele.');
  await evaluate(`window.eqPointer.dispatch('pointermove', ${dx}, ${dy}, 1)`);
  await waitFor(
    async () => {
      const after = await evaluate('window.eqPointer.fields()');
      return (
        Math.sign(after[index * 2] - before[index * 2]) === Math.sign(dx) &&
        Math.sign(after[index * 2 + 1] - before[index * 2 + 1]) ===
          -Math.sign(dy)
      );
    },
    `Bod ${index + 1} nezměnil hodnoty v očekávaném směru před ukončením tažení.`,
  );
  const after = await evaluate('window.eqPointer.fields()');
  for (const other of [0, 1, 2].filter((band) => band !== index))
    assert.deepEqual(
      after.slice(other * 2, other * 2 + 2),
      before.slice(other * 2, other * 2 + 2),
    );
}

async function finishEqualizerDrag(evaluate, type, dx, dy) {
  const before = await evaluate('window.eqPointer.fields()');
  await evaluate(`window.eqPointer.dispatch('${type}', ${dx}, ${dy}, 0)`);
  const after = await evaluate('window.eqPointer.fields()');
  assert.deepEqual(after, before);
  await evaluate(
    `window.eqPointer.dispatch('pointermove', ${dx + 40}, ${dy + 30}, 0)`,
  );
  assert.deepEqual(await evaluate('window.eqPointer.fields()'), after);
}

async function run(check) {
  const portFile = join(profile, 'DevToolsActivePort');
  await rm(portFile, { force: true });
  const app = spawn(
    executable,
    [
      `--user-data-dir=${profile}`,
      '--remote-debugging-port=0',
      // Keep Canvas and audio checks independent of test window visibility.
      '--disable-backgrounding-occluded-windows',
      '--disable-background-timer-throttling',
      '--proxy-server=http://127.0.0.1:9',
      '--proxy-bypass-list=<-loopback>',
    ],
    {
      stdio: ['ignore', 'ignore', 'inherit'],
    },
  );
  const stopped = once(app, 'exit');
  const deadline = setTimeout(
    () => {
      console.error('Časový limit smoke testu Electronu vypršel.');
      socket?.close();
      app.kill('SIGKILL');
    },
    process.env.SINE_COURSE_SCREENSHOTS_DIR ? 180_000 : 50_000,
  );
  let socket;
  try {
    const port = await waitFor(async () => {
      if (app.exitCode !== null || app.signalCode !== null)
        throw new Error(
          `SINE skončilo před načtením (${app.exitCode ?? app.signalCode}).`,
        );
      return (await readFile(portFile, 'utf8').catch(() => '')).split('\n')[0];
    }, 'SINE neotevřelo lokální kanál pro smoke test.');

    const target = await waitFor(async () => {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`, {
        signal: AbortSignal.timeout(3000),
      });
      const tabs = await response.json();
      return tabs.find(
        (tab) => tab.type === 'page' && tab.url.startsWith('app://sine/'),
      );
    }, 'SINE nenačetlo lokální stránku.');
    socket = new WebSocket(target.webSocketDebuggerUrl);
    await Promise.race([
      once(socket, 'open'),
      delay(5000, undefined, { ref: false }).then(() => {
        throw new Error('Kanál smoke testu se nepřipojil.');
      }),
    ]);

    let nextId = 0;
    async function send(method, params = {}) {
      const id = ++nextId;
      return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          socket.removeEventListener('message', receive);
          const detail = params.expression?.trim().slice(0, 120);
          reject(
            new Error(
              `Electron neodpověděl na ${method}${detail ? ` (${detail})` : ''}.`,
            ),
          );
        }, 8000);
        function receive(event) {
          const message = JSON.parse(event.data);
          if (message.id !== id) return;
          socket.removeEventListener('message', receive);
          clearTimeout(timeout);
          if (message.error) reject(new Error(message.error.message));
          else resolve(message.result);
        }
        socket.addEventListener('message', receive);
        socket.send(JSON.stringify({ id, method, params }));
      });
    }

    async function evaluate(expression) {
      const { result, exceptionDetails } = await send('Runtime.evaluate', {
        expression,
        awaitPromise: true,
        returnByValue: true,
        userGesture: true,
      });
      if (exceptionDetails)
        throw new Error(result.description ?? exceptionDetails.text);
      return result.value;
    }

    await waitFor(
      () =>
        evaluate(
          `document.querySelector('.brand span')?.textContent === 'SINE'`,
        ),
      'SINE se nenačetlo bez dostupného proxy.',
    );
    await send('Network.overrideNetworkState', {
      offline: true,
      latency: 0,
      downloadThroughput: 0,
      uploadThroughput: 0,
    });
    assert.equal(await evaluate('navigator.onLine'), false);
    assert.equal(await evaluate('isSecureContext'), true);
    assert.equal(
      await evaluate('typeof navigator.mediaDevices.getUserMedia'),
      'function',
    );
    assert.equal(await evaluate('typeof require'), 'undefined');
    assert.equal(
      await evaluate("document.querySelector('.version')?.textContent"),
      `Vývojová verze ${manifest.version}`,
    );
    assert.equal(
      await evaluate("window.open('https://example.invalid/') === null"),
      true,
    );
    console.log('Ověřen app://sine bez sítě, začíná kontrola záznamu.');
    await check(evaluate, send);
    socket.send(JSON.stringify({ id: ++nextId, method: 'Browser.close' }));
    await Promise.race([stopped, delay(3000, undefined, { ref: false })]);
  } finally {
    clearTimeout(deadline);
    socket?.close();
    await Promise.race([stopped, delay(2000, undefined, { ref: false })]);
    if (app.exitCode === null && app.signalCode === null) app.kill();
    await Promise.race([stopped, delay(3000, undefined, { ref: false })]);
    if (app.exitCode === null && app.signalCode === null) app.kill('SIGKILL');
    await stopped;
  }
}

async function chooseTheme(evaluate, theme) {
  await evaluate("document.querySelector('#nav-settings').click()");
  await evaluate(
    `document.querySelector('input[name=appearance][value=${theme}]').click()`,
  );
  assert.equal(await evaluate('document.documentElement.dataset.theme'), theme);
}

async function openTool(evaluate, tool) {
  if (
    (await evaluate(
      "document.querySelector('#nav-lab').getAttribute('aria-current')",
    )) !== 'page'
  ) {
    await evaluate("document.querySelector('#nav-lab').click()");
  }
  await evaluate(
    `document.getElementById(${JSON.stringify('tab-' + tool)}).click()`,
  );
}

async function checkCharts(evaluate, panel, width) {
  await openTool(evaluate, panel);
  await waitFor(
    () =>
      evaluate(`(() => {
        const canvases = [...document.querySelectorAll('#${panel} canvas')];
        return canvases.length > 0 && canvases.every((canvas) =>
          canvas.clientWidth > 0 && Math.abs(canvas.width / devicePixelRatio - canvas.clientWidth) <= 1);
      })()`),
    `Grafy panelu ${panel} se nevešly do rozměrů okna.`,
  );
  const view = await evaluate(`(() => {
    const panel = document.querySelector('#${panel}');
    const styles = getComputedStyle(document.documentElement);
    const canvases = [...panel.querySelectorAll('canvas')];
    const dark = document.documentElement.dataset.theme === 'dark';
    const background = dark ? [16, 30, 45] : [248, 250, 252];
    const luminance = (rgb) => rgb.reduce((sum, channel, index) => {
      const value = channel / 255;
      const linear = value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      return sum + linear * [0.2126, 0.7152, 0.0722][index];
    }, 0);
    const backgroundLum = luminance(background);
    return {
      width: document.documentElement.scrollWidth,
      page: styles.backgroundColor,
      scheme: styles.colorScheme,
      dark,
      plots: canvases.every((canvas) => {
        if (getComputedStyle(canvas).backgroundColor !== 'rgb(' + background.join(', ') + ')') return false;
        const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
        for (let index = 0; index < data.length; index += 4) {
          if (data[index + 3] < 128) continue;
          const alpha = data[index + 3] / 255;
          const color = luminance(background.map((channel, i) => channel * (1 - alpha) + data[index + i] * alpha));
          if ((Math.max(color, backgroundLum) + .05) / (Math.min(color, backgroundLum) + .05) >= 3) return true;
        }
        return false;
      }),
    };
  })()`);
  assert.equal(view.page, view.dark ? 'rgb(16, 28, 44)' : 'rgb(255, 255, 255)');
  assert.equal(view.scheme, view.dark ? 'dark' : 'light');
  assert.ok(view.width <= width, `Panel ${panel} přetéká při ${width} px.`);
  assert.ok(
    view.plots,
    `Panel ${panel} nezobrazuje dostatečně kontrastní data.`,
  );
}

async function clickVisible(evaluate, label) {
  await evaluate(`Array.from(document.querySelectorAll('button'))
    .find((button) => !button.closest('[hidden]') && button.textContent.trim() === ${JSON.stringify(label)}).click()`);
}

const screenshots = process.env.SINE_COURSE_SCREENSHOTS_DIR;
const navigationScreenshots = process.env.SINE_NAV_SCREENSHOTS_DIR;

async function captureCourse(
  evaluate,
  send,
  name,
  directory = screenshots,
  keepFocus = false,
) {
  if (!directory) return;
  await evaluate(
    `${keepFocus ? '' : 'document.activeElement?.blur(); window.scrollTo(0, 0);'} new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))`,
  );
  const { cssContentSize } = await send('Page.getLayoutMetrics');
  const { data } = await send('Page.captureScreenshot', {
    format: 'png',
    fromSurface: true,
    captureBeyondViewport: true,
    clip: {
      x: 0,
      y: 0,
      width: Math.ceil(cssContentSize.width),
      height: Math.ceil(cssContentSize.height),
      scale: 1,
    },
  });
  const theme = await evaluate('document.documentElement.dataset.theme');
  await writeFile(
    join(directory, `${theme}-${name}.png`),
    Buffer.from(data, 'base64'),
  );
}

async function courseScreenshotPair(evaluate, send, name, section = 'Výuka') {
  if (!screenshots) return;
  await captureCourse(evaluate, send, name);
  await chooseTheme(evaluate, 'light');
  await clickVisible(evaluate, section);
  await captureCourse(evaluate, send, name);
  await chooseTheme(evaluate, 'dark');
  await clickVisible(evaluate, section);
}

async function setCourseRange(evaluate, index, value) {
  await evaluate(`(() => {
    const field = document.querySelectorAll('.interactive-lesson input[type=range]')[${index}];
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, String(${value}));
    field.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
}

async function walkCourseLesson(evaluate, send, lesson) {
  const snapshot = (name) =>
    courseScreenshotPair(evaluate, send, `L${lesson}-${name}`);
  const count = await evaluate(
    "document.querySelectorAll('.course-position li').length",
  );
  const task = () =>
    evaluate(
      "document.querySelector('.course-task [role=status]')?.textContent",
    );
  const setSelect = (selector, value) =>
    evaluate(`(() => {
    const field = document.querySelector(${JSON.stringify(selector)});
    field.value = ${JSON.stringify(value)};
    field.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  const toggle = (index) =>
    evaluate(
      `document.querySelectorAll('.interactive-lesson input[type=checkbox]')[${index}].click()`,
    );
  for (let step = 1; step <= count; step++) {
    assert.equal(
      await evaluate(
        "document.querySelector('#nav-learning').getAttribute('aria-current')",
      ),
      'page',
    );
    assert.ok(
      await evaluate(
        "document.documentElement.scrollWidth <= innerWidth && !document.querySelector('.education-return')",
      ),
    );
    await snapshot(`krok-${step}`);
    const practice = await evaluate(
      "Boolean(document.querySelector('.course-task'))",
    );
    if (practice) {
      await clickVisible(evaluate, 'Ověřit výsledek');
      assert.match(await task(), /Zkus pozorovat znovu/);
      if (lesson === 2)
        await setSelect(
          '.interactive-lesson select',
          step === 5 ? 'steel' : 'vacuum',
        );
      if (lesson === 3)
        await setCourseRange(
          evaluate,
          step === 3 ? 1 : 0,
          step === 3 ? 60 : 400,
        );
      if (lesson === 4)
        await setCourseRange(
          evaluate,
          step === 2 ? 2 : step === 3 ? 1 : 0,
          step === 2 ? 0 : step === 3 ? 40 : 444,
        );
      if (lesson === 5) {
        await toggle(1);
        await toggle(2);
      }
      if (lesson === 6 && step === 3) await setCourseRange(evaluate, 1, 10);
      if (lesson === 6 && step === 6) {
        await clickVisible(evaluate, 'Zobrazit spektrum');
        await clickVisible(evaluate, 'Ověřit výsledek');
        assert.match(await task(), /Odečti frekvenci/);
        await evaluate(`(() => {
          const field = document.querySelector('.interactive-lesson input[type=number]');
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, '220');
          field.dispatchEvent(new Event('input', { bubbles: true }));
        })()`);
      }
      if (lesson === 7) {
        const options = await evaluate(
          "document.querySelectorAll('.course-components input').length",
        );
        assert.ok(options >= 2);
        for (let i = 1; i < options; i++) await toggle(i);
      }
      if (lesson === 8) await setCourseRange(evaluate, 1, step === 2 ? -24 : 9);
      await clickVisible(evaluate, 'Ověřit výsledek');
      assert.match(await task(), /Úkol splněn/);
      await snapshot(`ukol-${step}-splnen`);
    }
    if (step < count) await clickVisible(evaluate, 'Další část →');
  }
  await clickVisible(evaluate, 'Spustit kvíz');
  await snapshot('kviz');
  for (let i = 0; i < 4; i++) {
    await evaluate("document.querySelector('.course-quiz input').click()");
    await clickVisible(evaluate, 'Potvrdit odpověď');
    await clickVisible(
      evaluate,
      i === 3 ? 'Zobrazit výsledek' : 'Další otázka',
    );
  }
  assert.match(
    await evaluate("document.querySelector('.course-quiz').textContent"),
    /Správně/,
  );
  await snapshot('vysledek');
  if (lesson === 8) await clickVisible(evaluate, 'Zopakovat kvíz');
  await clickVisible(evaluate, 'Zpět na výukovou cestu');
}

async function walkFirstLesson(evaluate, send) {
  const snapshot = (name, section) =>
    courseScreenshotPair(evaluate, send, name, section);
  const title = () =>
    evaluate("document.querySelector('#course-step-title').textContent");
  const task = () =>
    evaluate(
      "document.querySelector('.course-task [role=status]')?.textContent",
    );
  const advance = async (position, name) => {
    await clickVisible(evaluate, 'Další část →');
    assert.match(
      await evaluate(
        "document.querySelector('.course-position p').textContent",
      ),
      new RegExp(`Část ${position} z 8`),
    );
    assert.equal(
      await evaluate(
        "document.querySelector('#nav-learning').getAttribute('aria-current')",
      ),
      'page',
    );
    assert.ok(
      await evaluate(
        "document.documentElement.scrollWidth <= innerWidth && !document.querySelector('.education-return')",
      ),
    );
    await snapshot(name);
  };
  assert.equal(await title(), 'Kde se bere zvuk?');
  await snapshot('01-zdroj');
  await advance(2, '02-kmitani');
  const point = () =>
    evaluate("document.querySelector('.course-point').getAttribute('cy')");
  const still = await point();
  await clickVisible(evaluate, 'Spustit pohyb');
  await waitFor(async () => (await point()) !== still, 'Struna se nepohnula.');
  await clickVisible(evaluate, 'Pozastavit pohyb');
  await advance(3, '03-vychylka');
  await clickVisible(evaluate, 'Ověřit výsledek');
  assert.match(await task(), /mimo rovnováhu/);
  await snapshot('03-vychylka-chyba');
  await evaluate("document.querySelector('.course-task summary').click()");
  await snapshot('03-vychylka-napoveda');
  await setCourseRange(evaluate, 0, 25);
  await clickVisible(evaluate, 'Ověřit výsledek');
  assert.match(await task(), /Úkol splněn.*nenulová amplituda/);
  await snapshot('03-vychylka-splneno');
  await clickVisible(evaluate, 'Přehled');
  await snapshot('09-pokracovani-z-prehledu', 'Přehled');
  await evaluate("document.querySelector('.overview .primary-action').click()");
  assert.equal(await title(), 'Rovnovážná poloha a výchylka');

  await advance(4, '04-amplituda');
  await setCourseRange(evaluate, 1, 75);
  await clickVisible(evaluate, 'Ověřit výsledek');
  assert.match(await task(), /0 %/);
  await setCourseRange(evaluate, 1, 0);
  await clickVisible(evaluate, 'Ověřit výsledek');
  assert.match(await task(), /Úkol splněn.*nulové amplitudě/);
  await snapshot('04-amplituda-splneno');

  await advance(5, '05-zvuk');
  const bitmap = () =>
    evaluate("document.querySelector('.wave-demo canvas').toDataURL()");
  await setCourseRange(evaluate, 0, 25);
  const dark = await bitmap();
  await chooseTheme(evaluate, 'light');
  await clickVisible(evaluate, 'Výuka');
  assert.equal(await title(), 'Od kmitání ke zvuku');
  assert.equal(
    await evaluate(
      "document.querySelector('.course-controls input[type=range]').value",
    ),
    '25',
  );
  await waitFor(
    async () => (await bitmap()) !== dark,
    'Změna motivu nepřekreslila vložený Canvas.',
  );
  const light = await bitmap();
  await evaluate(
    'new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))',
  );
  assert.equal(
    await bitmap(),
    light,
    'Přepnutí motivu rozběhlo pozastavený model.',
  );
  await chooseTheme(evaluate, 'dark');
  await clickVisible(evaluate, 'Výuka');

  await advance(6, '06-castice');
  for (const [width, height] of [
    [320, 680],
    [640, 350],
    [900, 720],
    [1440, 900],
    [1920, 1080],
  ]) {
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false,
    });
    assert.ok(
      await evaluate(`window.innerWidth === ${width} &&
      document.documentElement.scrollWidth <= ${width} &&
      document.querySelector('.wave-demo canvas').getBoundingClientRect().width <= ${width}`),
      `Výukový krok přetéká při ${width} × ${height}.`,
    );
    if (screenshots && (width === 320 || width === 640))
      await snapshot(`06-castice-${width}`);
  }
  await send('Emulation.setDeviceMetricsOverride', {
    width: screenshots ? 1280 : 320,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await advance(7, '07-vakuum');
  await evaluate("document.querySelector('.course-choices input').click()");
  await evaluate(`(() => {
    const field = document.querySelector('.course-medium select');
    field.value = 'vacuum';
    field.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  assert.equal(
    await evaluate("document.querySelectorAll('.wave-demo canvas').length"),
    1,
  );
  assert.match(
    await evaluate(
      "document.querySelector('.wave-demo canvas').getAttribute('aria-label')",
    ),
    /ve vakuu bez částic/,
  );
  await clickVisible(evaluate, 'Ověřit výsledek');
  assert.match(await task(), /Úkol splněn.*látka/);
  await snapshot('07-vakuum-splneno');

  await advance(8, '08-shrnuti');
  await clickVisible(evaluate, 'Spustit kvíz');
  await snapshot('08-kviz');
  for (const [index, value] of ['a', 'a', 'c', 'b'].entries()) {
    const radio = `document.querySelector('.course-quiz input[value="${value}"]')`;
    if (index === 0) {
      await send('Emulation.setFocusEmulationEnabled', { enabled: true });
      await evaluate(`${radio}.focus()`);
      const space = { key: ' ', code: 'Space', windowsVirtualKeyCode: 32 };
      await send('Input.dispatchKeyEvent', {
        type: 'keyDown',
        text: ' ',
        ...space,
      });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', ...space });
      assert.equal(await evaluate(`${radio}.checked`), true);
      await send('Emulation.setFocusEmulationEnabled', { enabled: false });
    } else await evaluate(`${radio}.click()`);
    await clickVisible(evaluate, 'Potvrdit odpověď');
    if (index < 2)
      await snapshot(index === 0 ? '08-kviz-chyba' : '08-kviz-spravne');
    await clickVisible(
      evaluate,
      index === 3 ? 'Zobrazit výsledek' : 'Další otázka',
    );
  }
  assert.match(
    await evaluate("document.querySelector('.course-quiz').textContent"),
    /Správně 3 z 4/,
  );
  assert.match(
    await evaluate("document.querySelector('.course-position p').textContent"),
    /Dokončené části 8 z 8/,
  );
  await snapshot('08-dokonceno');
  await clickVisible(evaluate, 'Zpět na výukovou cestu');
}

async function selectCoursePart(evaluate, position) {
  await evaluate(
    `document.querySelectorAll('.course-position button')[${position - 1}].click()`,
  );
}

async function partPoint(evaluate, position) {
  return evaluate(`(() => {
    const button = document.querySelectorAll('.course-position button')[${position - 1}];
    button.scrollIntoView({ block: 'nearest' });
    const bounds = button.getBoundingClientRect();
    return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  })()`);
}

async function verifyPartNavigation(evaluate, send) {
  const snapshot = (name) =>
    captureCourse(evaluate, send, name, navigationScreenshots, true);
  const position = () =>
    evaluate(
      "document.querySelector('.course-position button[aria-current=step]').textContent.trim()",
    );
  const keyboard = async (key, code, windowsVirtualKeyCode) => {
    const text = key === 'Enter' ? '\r' : key === ' ' ? ' ' : '';
    await send('Input.dispatchKeyEvent', {
      type: 'keyDown',
      key,
      code,
      windowsVirtualKeyCode,
      text,
    });
    await send('Input.dispatchKeyEvent', {
      type: 'keyUp',
      key,
      code,
      windowsVirtualKeyCode,
    });
  };
  await clickVisible(evaluate, 'Výuka');
  await clickVisible(evaluate, 'Co je vlastně zvuk?');
  for (const theme of ['dark', 'light']) {
    await chooseTheme(evaluate, theme);
    await clickVisible(evaluate, 'Výuka');
    for (const width of [320, 540, 900, 1440, 1920]) {
      await send('Emulation.setDeviceMetricsOverride', {
        width,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });
      const measure = await evaluate(`(() => {
        const buttons = [...document.querySelectorAll('.course-position button')];
        return {
          count: buttons.length,
          width: document.documentElement.scrollWidth,
          targets: buttons.map(button => {
            const rect = button.getBoundingClientRect();
            return [rect.x, rect.right, rect.y, rect.bottom, rect.width, rect.height, Boolean(button.getAttribute('aria-label'))];
          }),
          current: buttons.filter(button => button.getAttribute('aria-current') === 'step').length,
        };
      })()`);
      assert.equal(measure.count, 8);
      assert.equal(measure.current, 1);
      assert.ok(measure.width <= width);
      for (const [
        i,
        [left, right, top, bottom, w, h, labelled],
      ] of measure.targets.entries()) {
        assert.ok(
          left >= 0 && right <= width && w >= 44 && h >= 44 && labelled,
        );
        assert.ok(
          measure.targets
            .slice(i + 1)
            .every(
              ([x, r, y, b]) =>
                right <= x || r <= left || bottom <= y || b <= top,
            ),
          'Segmenty se překrývají.',
        );
      }
      console.log(
        `Části lekce ${theme} ${width} px: nejmenší cíl ${Math.floor(Math.min(...measure.targets.map((target) => target[4])))} × ${Math.floor(Math.min(...measure.targets.map((target) => target[5])))} CSS px.`,
      );
      if (width === 320) await snapshot('01-uzke-okno');
    }
    await send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await selectCoursePart(evaluate, 1);
    await snapshot('02-prvni-cast');
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
    const fifth = await partPoint(evaluate, 5);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...fifth });
    await waitFor(
      () =>
        evaluate(
          "document.querySelector('.course-position-name').textContent.includes('Od kmitání ke zvuku')",
        ),
      'Chybí název části při najetí.',
    );
    if (navigationScreenshots) {
      // DevTools screenshot capture can clear synthetic hover. Focus keeps the
      // identical catalogue label visible in the screenshot.
      await evaluate(
        "document.querySelectorAll('.course-position button')[4].focus()",
      );
    }
    await snapshot('03-nazev-segmentu');
    await send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      button: 'left',
      clickCount: 1,
      ...fifth,
    });
    await send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      button: 'left',
      clickCount: 1,
      ...fifth,
    });
    assert.equal(await position(), '5');
    await snapshot('04-primy-prechod');
    const second = await partPoint(evaluate, 2);
    await send('Emulation.setTouchEmulationEnabled', {
      enabled: true,
      maxTouchPoints: 1,
    });
    await send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [second],
    });
    await send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    assert.equal(await position(), '2');
    await send('Emulation.setTouchEmulationEnabled', { enabled: false });
    await send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await evaluate("document.querySelector('.course-position button').focus()");
    await keyboard('Tab', 'Tab', 9);
    assert.equal(
      await evaluate(
        "document.activeElement === document.querySelectorAll('.course-position button')[1]",
      ),
      true,
    );
    assert.equal(
      await evaluate("document.activeElement.matches(':focus-visible')"),
      true,
    );
    await snapshot('05-klavesnicovy-focus');
    await keyboard('Tab', 'Tab', 9);
    assert.equal(
      await evaluate(
        "document.activeElement === document.querySelectorAll('.course-position button')[2]",
      ),
      true,
    );
    await keyboard('Enter', 'Enter', 13);
    await waitFor(
      async () => /^3/.test(await position()),
      'Enter neotevřel třetí část.',
    );

    await setCourseRange(evaluate, 0, 25);
    await clickVisible(evaluate, 'Ověřit výsledek');
    await selectCoursePart(evaluate, 1);
    await clickVisible(evaluate, 'Další část →');
    await evaluate(
      "document.querySelectorAll('.course-position button')[2].focus()",
    );
    await keyboard(' ', 'Space', 32);
    assert.match(await position(), /^3.*✓/s);
    assert.equal(
      await evaluate("Boolean(document.querySelector('.course-solved'))"),
      true,
    );
    assert.ok(
      await evaluate(`(() => {
        const [completed, incomplete, current] = document.querySelectorAll('.course-position button');
        const colors = [completed, incomplete, current].map(button => getComputedStyle(button).borderBottomColor);
        const probe = document.createElement('span');
        probe.style.color = 'var(--accent)';
        document.body.append(probe);
        const accent = getComputedStyle(probe).color;
        probe.remove();
        return new Set(colors).size === 3 && colors[2] === accent;
      })()`),
      'Dokončený aktuální segment musí mít tyrkysovou čáru odlišenou od zelené a šedé.',
    );
    await snapshot('06-dokoncena-aktualni-cast');
    await send('Emulation.setFocusEmulationEnabled', { enabled: false });
    await selectCoursePart(evaluate, 5);
    await selectCoursePart(evaluate, 2);
  }
  await selectCoursePart(evaluate, 8);
  assert.match(
    await evaluate("document.querySelector('#course-step-title').textContent"),
    /Co už o zvuku víš/,
  );
  await clickVisible(evaluate, 'Spustit kvíz');
  await evaluate("document.querySelector('.course-quiz input').click()");
  await clickVisible(evaluate, 'Potvrdit odpověď');
  await clickVisible(evaluate, 'Další otázka');
  await selectCoursePart(evaluate, 4);
  await selectCoursePart(evaluate, 8);
  assert.match(
    await evaluate(
      "document.querySelector('#education-quiz-title').textContent",
    ),
    /Otázka 2 z 4/,
  );
  await selectCoursePart(evaluate, 5);
  await selectCoursePart(evaluate, 2);
  await clickVisible(evaluate, 'Spustit pohyb');
  await selectCoursePart(evaluate, 2);
  assert.ok(
    await evaluate(
      "Array.from(document.querySelectorAll('.interactive-lesson button')).some(button => button.textContent === 'Pozastavit pohyb')",
    ),
  );
}

try {
  await run(verifyPartNavigation);
  await run(async (evaluate) => {
    assert.match(
      await evaluate("document.querySelector('.overview-last').textContent"),
      /Část 2 z 8/,
    );
    await clickVisible(evaluate, 'Pokračovat v lekci →');
    assert.equal(
      await evaluate(
        "document.querySelector('#course-step-title').textContent",
      ),
      'Co je kmitání?',
    );
    await clickVisible(evaluate, 'Zpět na výukovou cestu');
    await clickVisible(evaluate, 'Proč každý zvuk zní jinak?');
    await evaluate(`(() => {
      window.sinePreviewEvents = { started: 0, stopped: 0 };
      const start = AudioBufferSourceNode.prototype.start;
      const stop = AudioBufferSourceNode.prototype.stop;
      AudioBufferSourceNode.prototype.start = function (...args) { window.sinePreviewEvents.started++; return start.apply(this, args); };
      AudioBufferSourceNode.prototype.stop = function (...args) { window.sinePreviewEvents.stopped++; return stop.apply(this, args); };
    })()`);
    await clickVisible(evaluate, 'Přehrát tón');
    await waitFor(
      () => evaluate('window.sinePreviewEvents.started === 1'),
      'Výukový poslech nezačal.',
    );
    await selectCoursePart(evaluate, 1);
    assert.equal(await evaluate('window.sinePreviewEvents.stopped'), 0);
    await selectCoursePart(evaluate, 3);
    await waitFor(
      () => evaluate('window.sinePreviewEvents.stopped === 1'),
      'Přímý přechod nezastavil poslech.',
    );
    assert.equal(await evaluate('window.sinePreviewEvents.started'), 1);
    await chooseTheme(evaluate, 'dark');
    await evaluate("localStorage.removeItem('sine.education.progress.v1')");
  });
  await run(async (evaluate, send) => {
    assert.equal(
      await evaluate('document.documentElement.dataset.theme'),
      'dark',
    );
    for (const width of [320, 640, 900, 1280, 1440, 1920]) {
      await send('Emulation.setDeviceMetricsOverride', {
        width,
        height: width === 640 ? 350 : 800,
        deviceScaleFactor: 1,
        mobile: false,
      });
      assert.ok(
        await evaluate(`(() => {
        const nav = [...document.querySelectorAll('.section-nav button')];
        return document.documentElement.scrollWidth <= ${width} &&
          nav.length === 4 && nav.every((button) => {
            const rect = button.getBoundingClientRect();
            return rect.width > 0 && rect.left >= 0 && rect.right <= ${width};
          });
      })()`),
        `Navigace nebo Přehled přetéká při ${width} px.`,
      );
    }
    await send('Emulation.setDeviceMetricsOverride', {
      // Equivalent layout and device density to a 900px window at 150% zoom.
      width: 600,
      height: 400,
      deviceScaleFactor: 1.5,
      mobile: false,
    });
    assert.ok(
      await evaluate(`window.devicePixelRatio === 1.5 &&
        document.documentElement.scrollWidth <= 600 &&
        [...document.querySelectorAll('.section-nav button, .overview button')].every((button) => {
          const rect = button.getBoundingClientRect();
          return rect.width > 0 && rect.left >= 0 && rect.right <= 600;
        })`),
      'Přehled při 150% zvětšení přetéká.',
    );

    await send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await evaluate("document.querySelector('#nav-overview').focus()");
    const tab = { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 };
    await send('Input.dispatchKeyEvent', { type: 'keyDown', ...tab });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', ...tab });
    assert.equal(await evaluate('document.activeElement.id'), 'nav-learning');
    const activate = { key: ' ', code: 'Space', windowsVirtualKeyCode: 32 };
    await send('Input.dispatchKeyEvent', {
      type: 'keyDown',
      text: ' ',
      ...activate,
    });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', ...activate });
    assert.equal(
      await evaluate(
        "document.querySelector('#nav-learning').getAttribute('aria-current')",
      ),
      'page',
    );
    await evaluate("document.querySelector('#nav-overview').click()");
    await send('Emulation.setFocusEmulationEnabled', { enabled: false });

    await evaluate(`(() => {
      window.sineEducationLaunches = { audio: 0, microphone: 0 };
      navigator.mediaDevices.getUserMedia = async () => {
        window.sineEducationLaunches.microphone++;
        throw new Error('Lekce spustila mikrofon.');
      };
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        window.sineEducationLaunches.audio++;
        return start.apply(this, args);
      };
    })()`);
    assert.equal(
      await evaluate(
        "document.querySelector('#nav-overview').getAttribute('aria-current')",
      ),
      'page',
    );
    await clickVisible(evaluate, 'Výuka');
    const titles = await evaluate(
      "Array.from(document.querySelectorAll('.education-lessons button'), (button) => button.textContent)",
    );
    assert.equal(titles.length, 8);
    await send('Emulation.setDeviceMetricsOverride', {
      width: 320,
      height: 760,
      deviceScaleFactor: 1,
      mobile: false,
    });
    assert.ok(await evaluate('document.documentElement.scrollWidth <= 320'));
    for (const [lessonIndex, title] of titles.entries()) {
      if (lessonIndex === 4 || screenshots) {
        await send('Emulation.setDeviceMetricsOverride', {
          width: screenshots ? 1280 : 900,
          height: 900,
          deviceScaleFactor: 1,
          mobile: false,
        });
      }
      if (lessonIndex === 0)
        await courseScreenshotPair(evaluate, send, '00-vyukova-cesta');
      await clickVisible(evaluate, title);
      if (lessonIndex === 0) {
        await walkFirstLesson(evaluate, send);
        continue;
      }
      await walkCourseLesson(evaluate, send, lessonIndex + 1);
    }
    assert.deepEqual(await evaluate('window.sineEducationLaunches'), {
      audio: 0,
      microphone: 0,
    });
    assert.equal(
      await evaluate(
        "document.querySelector('.education-module progress').value",
      ),
      8,
    );
  });

  await run(async (evaluate, send) => {
    assert.equal(
      await evaluate(
        "document.querySelector('#nav-overview').getAttribute('aria-current')",
      ),
      'page',
    );
    for (const width of [320, 900]) {
      await send('Emulation.setDeviceMetricsOverride', {
        width,
        height: 760,
        deviceScaleFactor: 2,
        mobile: false,
      });
      await checkCharts(evaluate, 'physics', width);
    }
    const physicsButton = (text) =>
      evaluate(
        `Array.from(document.querySelectorAll('#physics button')).find((button) => button.textContent === ${JSON.stringify(text)})?.click()`,
      );
    await physicsButton('Spustit animaci');
    const particles = () =>
      evaluate("document.querySelector('#physics canvas').toDataURL()");
    const animated = await particles();
    await waitFor(
      async () => (await particles()) !== animated,
      'Částice se nepohybují.',
    );
    await physicsButton('Pozastavit animaci');
    const stopped = await particles();
    await delay(120);
    assert.equal(await particles(), stopped);
    const setWaveFrequency = (frequency) =>
      evaluate(`(() => {
      const field = document.querySelector('#physics input[type=number]');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, String(${frequency}));
      field.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    const setMedium = (medium) =>
      evaluate(`(() => {
      const field = document.querySelector('#physics select');
      field.value = '${medium}';
      field.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
    const physicsLayout = () =>
      evaluate(`({
      columns: window.sinePhysicsPoints,
      extent: Number(document.querySelector('#physics input[aria-label^="Poloha sondy"]')?.max),
      lengths: [...document.querySelectorAll('.wavelength-row svg path:first-of-type')]
        .map((path) => Number(path.getAttribute('d').split(' ').at(-2))),
    })`);
    await evaluate(`(() => {
      const canvas = document.querySelector('#physics canvas');
      const context = canvas.getContext('2d');
      const clearRect = context.clearRect;
      context.clearRect = function (...args) {
        window.sinePhysicsPoints = [];
        return clearRect.apply(this, args);
      };
      const arc = context.arc;
      context.arc = function (...args) {
        if (args[1] === 33) window.sinePhysicsPoints.push([args[0], args[2]]);
        return arc.apply(this, args);
      };
    })()`);
    const setPhase = (degrees) =>
      evaluate(`(() => {
      const field = document.querySelector('#physics input[max="360"]');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, String(${degrees}));
      field.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await setPhase(0);
    await setPhase(90);
    const measurePhysics = () =>
      evaluate(`({
      viewport: window.innerWidth,
      ratio: window.devicePixelRatio,
      canvases: Array.from(document.querySelectorAll('#physics canvas'),
        ({ clientWidth, clientHeight, width, height }) => ({
          css: [clientWidth, clientHeight], backing: [width, height],
        })),
    })`);
    let previousWidth = Infinity;
    for (const windowWidth of [900, 540, 320, 280]) {
      await send('Emulation.setDeviceMetricsOverride', {
        width: windowWidth,
        height: 760,
        deviceScaleFactor: 2,
        mobile: false,
      });
      const measurement = await waitFor(async () => {
        const measured = await measurePhysics();
        return (
          measured.canvases.length === 3 &&
          measured.canvases.every(
            ({ css, backing }) =>
              css[0] > 0 &&
              css[0] < previousWidth &&
              css[0] <= measured.viewport &&
              Math.abs(backing[0] - css[0] * measured.ratio) <= 1 &&
              Math.abs(backing[1] - css[1] * measured.ratio) <= 1,
          ) &&
          measured
        );
      }, `Fyzika zvuku neupravila rozměry Canvasu v okně ${windowWidth} px.`);
      console.log(
        `Canvas fyziky při požadované šířce ${windowWidth} px: ${JSON.stringify(measurement)}`,
      );
      const canvasWidth = measurement.canvases[0].css[0];
      previousWidth = canvasWidth;
      const plotWidth = canvasWidth - 62;
      const count = Math.min(60, Math.floor(plotWidth / 3));
      assert.ok(count >= 50);
      for (const [medium, speed] of [
        ['steel', 5960],
        ['water', 1480],
        ['air', 343],
      ]) {
        await setMedium(medium);
        for (const frequency of [20, 100, 200, 259, 260, 261, 400, 500]) {
          await setWaveFrequency(frequency);
          const { columns, extent, lengths } = await physicsLayout();
          assert.ok(Math.abs(extent - (3 * speed) / frequency) < 1e-8);
          assert.equal(columns.length, count);
          assert.ok(Math.abs(lengths[1] / lengths[0] - 200 / frequency) < 1e-8);
          assert.equal(Math.max(...lengths), 600);
          for (const [index, [x, radius]] of columns.entries()) {
            const fraction = (index + 0.5) / count;
            const expected =
              44 +
              plotWidth *
                (fraction +
                  (0.065 / (6 * Math.PI)) *
                    Math.sin(Math.PI / 2 - 6 * Math.PI * fraction));
            assert.ok(Math.abs(x - expected) < 1e-6);
            if (index > 0)
              assert.ok(
                x - columns[index - 1][0] > radius + columns[index - 1][1],
              );
          }
        }
        // Exercise both material-to-air transitions with the same phase.
        await setMedium('air');
        assert.equal((await physicsLayout()).columns.length, count);
      }
    }
    for (let frequency = 20; frequency <= 500; frequency += 20) {
      await setWaveFrequency(frequency);
      assert.equal(
        (await physicsLayout()).columns.length,
        Math.min(60, Math.floor((previousWidth - 62) / 3)),
      );
    }
    await setMedium('vacuum');
    await waitFor(async () => {
      const { columns, lengths } = await physicsLayout();
      return columns.length === 0 && lengths.length === 0;
    }, 'Po přepnutí do vakua zůstaly zobrazené částice nebo vlnové délky.');
    await setMedium('water');
    await waitFor(
      async () => (await physicsLayout()).columns.length > 0,
      'Částice se po návratu z vakua neobnovily.',
    );
    const highlighted = await physicsLayout();
    await evaluate(
      "document.querySelector('#physics .physics-check input').click()",
    );
    assert.equal(
      new Set((await physicsLayout()).columns.map(([, radius]) => radius)).size,
      1,
    );
    assert.ok(
      new Set(highlighted.columns.map(([, radius]) => radius)).size > 1,
    );
    await setPhase(180);
    assert.notDeepEqual((await physicsLayout()).columns, highlighted.columns);
    await physicsButton('Spustit animaci');
    const resumed = await particles();
    await send('Emulation.setDeviceMetricsOverride', {
      width: 900,
      height: 760,
      deviceScaleFactor: 2,
      mobile: false,
    });
    await waitFor(
      async () =>
        (await physicsLayout()).columns.length === 60 &&
        (await particles()) !== resumed,
      'Částice se po obnovení animace a změně velikosti nevykreslily.',
    );
    const setCanvasWidth = (width) =>
      evaluate(`document.querySelectorAll('#physics canvas').forEach(
        (canvas) => { canvas.style.width = ${JSON.stringify(width)}; }
      )`);
    const physicsPixels = () =>
      evaluate(`Array.from(document.querySelectorAll('#physics canvas'), (canvas) => ({
        width: canvas.clientWidth,
        drawn: canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height)
          .data.some((value, i) => i % 4 === 3 && value > 0),
      }))`);
    for (const paused of [false, true]) {
      if (paused) await physicsButton('Pozastavit animaci');
      assert.ok((await physicsPixels()).every(({ drawn }) => drawn));
      await setCanvasWidth('80px');
      await waitFor(async () => {
        const pixels = await physicsPixels();
        return (
          pixels.length === 2 &&
          pixels.every(({ width, drawn }) => width === 80 && !drawn)
        );
      }, 'Zúžené Canvasy stále zobrazují starý snímek.');
      assert.match(
        await evaluate(
          "document.querySelector('#physics [role=status]').textContent",
        ),
        /Rozšiř okno/,
      );
      await setWaveFrequency(paused ? 400 : 100);
      await setCanvasWidth('');
      await waitFor(async () => {
        const pixels = await physicsPixels();
        const { extent } = await physicsLayout();
        return (
          pixels.length === 3 &&
          pixels.every(({ width, drawn }) => width > 100 && drawn) &&
          Math.abs(extent - (3 * 1480) / (paused ? 400 : 100)) < 1e-8
        );
      }, 'Simulace se po rozšíření neobnovila s aktuální frekvencí.');
      const current = await particles();
      if (paused) {
        await evaluate(
          'new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))',
        );
        assert.equal(await particles(), current);
      } else {
        await waitFor(
          async () => (await particles()) !== current,
          'Animace se po rozšíření nehýbe.',
        );
      }
    }
    const pausedDark = await particles();
    const beforeTheme = await physicsLayout();
    await chooseTheme(evaluate, 'light');
    assert.equal(
      await evaluate(
        "JSON.parse(localStorage.getItem('sine.preferences.v1')).theme",
      ),
      'light',
    );
    await openTool(evaluate, 'physics');
    await waitFor(async () => {
      const pixels = await physicsPixels();
      return (
        pixels.length === 3 &&
        pixels.every(({ drawn }) => drawn) &&
        (await particles()) !== pausedDark
      );
    }, 'Pozastavený Canvas nebyl překreslen ve světlém režimu.');
    assert.deepEqual(await physicsLayout(), beforeTheme);
    assert.ok(
      await evaluate(
        "Boolean([...document.querySelectorAll('#physics button')].find((button) => button.textContent === 'Spustit animaci'))",
      ),
    );
    const pausedLight = await particles();
    await evaluate(
      'new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))',
    );
    assert.equal(await particles(), pausedLight);

    await openTool(evaluate, 'recorder');
    await openTool(evaluate, 'physics');
    await physicsButton('Obnovit výchozí nastavení');
    assert.ok(Math.abs((await physicsLayout()).extent - 5.145) < 1e-8);
    await openTool(evaluate, 'synthesis');
    const chooseWave = (preset) =>
      evaluate(`(() => {
      const field = document.querySelector('#synthesis select');
      field.value = ${JSON.stringify(preset)};
      field.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
    const waveFrequencies = () =>
      evaluate(
        "Array.from(document.querySelectorAll('#synthesis input[type=number]'), (input) => input.valueAsNumber)",
      );
    await evaluate(`(() => {
      const original = AudioBufferSourceNode.prototype.start;
      window.sineTeachingStarts = 0;
      AudioBufferSourceNode.prototype.start = function (...args) {
        window.sineTeachingStarts++;
        return original.apply(this, args);
      };
      window.sineRestoreStart = () => { AudioBufferSourceNode.prototype.start = original; };
    })()`);
    for (const [id, frequencies] of [
      ['pure-tone', [440]],
      ['constructive-interference', [440, 440]],
      ['destructive-interference', [440, 440]],
      ['harmonics', [220, 440, 660, 880]],
      ['square-wave-approximation', [200, 600, 1000, 1400, 1800]],
      ['beats', [440, 444]],
    ]) {
      await chooseWave(id);
      assert.deepEqual(await waveFrequencies(), frequencies);
      assert.equal(await evaluate('window.sineTeachingStarts'), 0);
    }
    assert.match(
      await evaluate(
        "document.querySelector('#synthesis .waveform-axis').textContent",
      ),
      /1\s?000 ms/,
    );
    assert.equal(
      await evaluate(
        "document.querySelector('#synthesis canvas').getAttribute('aria-label')",
      ),
      'Obálka výsledného součtu',
    );
    for (const width of [320, 900]) {
      await send('Emulation.setDeviceMetricsOverride', {
        width,
        height: 760,
        deviceScaleFactor: 2,
        mobile: false,
      });
      await checkCharts(evaluate, 'synthesis', width);
    }
    await send('Emulation.setFocusEmulationEnabled', { enabled: true });
    assert.equal(
      await evaluate(`(() => {
        const summary = document.querySelector('#synthesis summary');
        summary.focus();
        return document.activeElement === summary;
      })()`),
      true,
    );
    const activate = { key: ' ', code: 'Space', windowsVirtualKeyCode: 32 };
    await send('Input.dispatchKeyEvent', {
      type: 'keyDown',
      text: ' ',
      ...activate,
    });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', ...activate });
    await waitFor(
      () => evaluate("document.querySelector('#synthesis details').open"),
      'Mezerník neotevřel výukové vysvětlení.',
    );
    await send('Emulation.setFocusEmulationEnabled', { enabled: false });
    await evaluate(`(() => {
      const input = document.querySelectorAll('#synthesis input[type=number]')[1];
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '442');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    assert.deepEqual(await waveFrequencies(), [440, 442]);
    assert.match(
      await evaluate(
        "document.querySelector('#synthesis .synthesis-result').textContent",
      ),
      /2 za sekundu/,
    );
    assert.equal(
      await evaluate(
        "document.querySelector('#synthesis select').selectedOptions[0].textContent",
      ),
      'Vlastní nastavení',
    );
    assert.equal(await evaluate('window.sineTeachingStarts'), 0);
    await evaluate('window.sineRestoreStart()');
    await openTool(evaluate, 'recorder');
    assert.equal(
      await evaluate("document.querySelector('#physics').hidden"),
      true,
    );
    await send('Emulation.clearDeviceMetricsOverride');
    // Replace only the microphone with four known tones. The packaged
    // renderer still executes its actual capture, worklet and IndexedDB code.
    await evaluate(`(() => {
      navigator.mediaDevices.getUserMedia = async () => {
        const context = new AudioContext();
        const gain = context.createGain();
        gain.gain.value = 0.055;
        const output = context.createMediaStreamDestination();
        gain.connect(output);
        const tones = [120, 440, 1400, 6400].map((hz) => {
          const tone = context.createOscillator();
          tone.frequency.value = hz;
          tone.connect(gain);
          tone.start();
          return tone;
        });
        const [track] = output.stream.getAudioTracks();
        const stop = track.stop.bind(track);
        track.stop = () => { stop(); tones.forEach((tone) => tone.stop()); void context.close(); };
        await context.resume();
        return output.stream;
      };
      // Make any unexpected fallback visible rather than hiding worklet errors.
      window.MediaRecorder = undefined;
      document.querySelector('.recorder-controls button').click();
    })()`);
    await waitFor(
      () =>
        evaluate(
          `(() => { const progress = document.querySelector('progress'); return progress && progress.value < progress.max - 0.1; })()`,
        ),
      'AudioWorklet nedodal skutečné PCM.',
    );
    assert.equal(await evaluate("document.querySelector('progress').max"), 10);
    await waitFor(
      () =>
        evaluate(
          `document.querySelector('#spectrum-title') && !document.querySelector('[aria-live="polite"]') && document.querySelector('#recorder .signal-details')?.textContent`,
        ),
      'PCM se neuložilo.',
    );
    assert.match(
      await evaluate(
        "document.querySelector('#recorder .signal-details').textContent",
      ),
      /Počet kanálů1/,
    );
    const details = await evaluate(`Array.from(
      document.querySelectorAll('#recorder .signal-details dd'),
      (item) => item.textContent,
    )`);
    const integer = (text) => Number(text.replace(/[^0-9]/g, ''));
    assert.equal(details[0], '10 s');
    assert.equal(integer(details[3]), 10 * integer(details[1]));

    await send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-color-scheme', value: 'dark' }],
    });
    for (const width of [900, 320]) {
      await send('Emulation.setDeviceMetricsOverride', {
        width,
        height: 760,
        deviceScaleFactor: 1,
        mobile: false,
      });
      for (const panel of ['recorder', 'fourier', 'synthesis'])
        await checkCharts(evaluate, panel, width);
    }
    await evaluate(`(() => {
      const current = document.querySelector('#tab-synthesis');
      current.focus();
      current.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    })()`);
    assert.equal(
      await evaluate(
        "document.activeElement.id === 'tab-physics' && document.activeElement.getAttribute('aria-selected') === 'true'",
      ),
      true,
    );
    await openTool(evaluate, 'recorder');
    const probe = await evaluate(`(() => {
      const canvas = document.querySelector('.spectrum canvas');
      const bounds = canvas.getBoundingClientRect();
      canvas.dispatchEvent(new PointerEvent('pointermove', {
        clientX: bounds.left,
        clientY: bounds.top + bounds.height / 2,
      }));
      return {
        label: document.querySelector('.spectrum-axis span').textContent,
        text: document.querySelector('.spectrum-tooltip').textContent,
        guide: !document.querySelector('.spectrum-guide').hidden,
      };
    })()`);
    assert.equal(probe.label, '20 Hz');
    assert.match(probe.text, /Kurzor ≈ 20 Hz · FFT bin/);
    assert.ok(probe.guide);

    await openTool(evaluate, 'fourier');
    const from = await evaluate(`(() => {
      const selection = document.querySelector('.analysis-window');
      selection.focus();
      const position = selection.getAttribute('aria-valuenow');
      selection.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      return position;
    })()`);
    const selection = await evaluate(`(() => {
      const item = document.querySelector('.analysis-window');
      return {
        outline: getComputedStyle(item).outlineColor,
        width: item.getBoundingClientRect().width,
        position: item.getAttribute('aria-valuenow'),
      };
    })()`);
    assert.equal(selection.outline, 'rgb(23, 109, 122)');
    assert.ok(selection.width >= 2);
    assert.notEqual(selection.position, from);
    await openTool(evaluate, 'recorder');
    const options = await evaluate(`(() => {
      const preset = document.querySelector('[aria-label="Předvolba ekvalizéru"]');
      const chart = document.querySelector('.spectrum-chart');
      return {
        above: preset.getBoundingClientRect().bottom <= chart.getBoundingClientRect().top,
        visible: preset.getBoundingClientRect().width > 0 && getComputedStyle(preset).visibility === 'visible',
        names: Array.from(preset.options, (option) => option.textContent),
        selected: preset.value,
      };
    })()`);
    assert.deepEqual(options, {
      above: true,
      visible: true,
      names: ['Původní zvuk', 'Pod vodou', 'Vysílačka', 'Telefon', 'Vlastní'],
      selected: '0',
    });
    async function choosePreset(index) {
      await evaluate(`(() => {
        const preset = document.querySelector('[aria-label="Předvolba ekvalizéru"]');
        preset.value = '${index}';
        preset.dispatchEvent(new Event('change', { bubbles: true }));
      })()`);
    }
    await choosePreset(2);
    await evaluate(`(() => {
      window.sineStarts = 0;
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        window.sineStarts++;
        return start.apply(this, args);
      };
      window.sineReadings = [];
      const read = AnalyserNode.prototype.getFloatTimeDomainData;
      const weights = [120, 440, 1400, 6400].map((hz) => {
        const sine = new Float64Array(4096);
        const cosine = new Float64Array(4096);
        for (let frame = 0; frame < 4096; frame++) {
          const hann = 0.5 - 0.5 * Math.cos(2 * Math.PI * frame / 4096);
          const phase = 2 * Math.PI * hz * frame / ${integer(details[1])};
          sine[frame] = hann * Math.sin(phase);
          cosine[frame] = hann * Math.cos(phase);
        }
        return { sine, cosine };
      });
      AnalyserNode.prototype.getFloatTimeDomainData = function (samples) {
        read.call(this, samples);
        if (samples.length !== 4096) return;
        const peak = samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
        const magnitudes = weights.map(({ sine, cosine }) => {
          let real = 0;
          let imaginary = 0;
          for (let frame = 0; frame < samples.length; frame++) {
            real += samples[frame] * cosine[frame];
            imaginary += samples[frame] * sine[frame];
          }
          return Math.hypot(real, imaginary);
        });
        window.sineReadings.push({ peak, magnitudes });
        if (window.sineReadings.length > 4) window.sineReadings.shift();
      };
    })()`);
    const fields = () =>
      evaluate(
        `Array.from(document.querySelectorAll('.spectrum fieldset input[type=number]'), (input) => input.valueAsNumber)`,
      );
    assert.deepEqual(await fields(), [450, -36, 1400, 10, 3000, -36]);
    for (const width of [320, 900]) {
      await send('Emulation.setDeviceMetricsOverride', {
        width,
        height: 760,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await checkCharts(evaluate, 'recorder', width);
      assert.match(
        await evaluate("document.querySelector('.spectrum-units').textContent"),
        /dBFS.*dB\)/,
      );
    }
    await evaluate(
      `[...document.querySelectorAll('#recorder button')].find((button) => button.textContent === 'Přehrát nahrávku').click()`,
    );
    for (const [index, expectedFields, expectedDb] of [
      [2, [450, -36, 1400, 10, 3000, -36], [-34.7, -17.3, 1.9, -30]],
      [1, [250, 3, 1000, -6, 600, -36], [2.3, -14, -35.1, -36.1]],
      [3, [300, -36, 1500, 0, 3400, -36], [-31.8, -11.7, -4.9, -28.8]],
      [0, [250, 0, 1000, 0, 4000, 0], [0, 0, 0, 0]],
    ]) {
      await choosePreset(index);
      assert.deepEqual(await fields(), expectedFields);
      await waitFor(
        () =>
          evaluate(`(() => {
        const [dry, wet] = window.sineReadings.slice(-2);
        if (!dry || !wet || wet.peak > 1 || dry.magnitudes.some((value) => value < 30)) return false;
        return ${JSON.stringify(expectedDb)}.every((expected, bin) =>
          Math.abs(20 * Math.log10(wet.magnitudes[bin] / dry.magnitudes[bin]) - expected) < 1);
      })()`),
        `Živý výstup zvukové předvolby ${index} neodpovídá očekávanému účinku.`,
      );
    }
    assert.equal(await evaluate('window.sineStarts'), 1);
    await choosePreset(2);
    await installEqualizerPointer(evaluate);
    for (const [index, dx, dy] of [
      [0, 45, -8],
      [1, 25, -18],
      [2, -60, 8],
    ]) {
      await beginEqualizerDrag(evaluate, index, dx, dy);
      assert.equal(await evaluate('window.sineStarts'), 1);
      await finishEqualizerDrag(evaluate, 'pointerup', dx, dy);
    }
    for (const [type, dx, dy] of [
      ['pointercancel', -16, 20],
      ['lostpointercapture', 16, -12],
    ]) {
      await beginEqualizerDrag(evaluate, 1, dx, dy);
      await finishEqualizerDrag(evaluate, type, dx, dy);
      assert.equal(await evaluate('window.sineStarts'), 1);
    }
    // Isolate the peaking filter on the captured 440 Hz tone.
    for (const index of [0, 2]) {
      await evaluate(
        `document.querySelectorAll('.eq-settings fieldset')[${index}].querySelector('input[type=checkbox]').click()`,
      );
    }
    for (const [index, value] of [
      [0, 440],
      [1, -48],
    ]) {
      await evaluate(`(() => {
        const input = document.querySelectorAll('.eq-settings fieldset')[1].querySelectorAll('input[type=number]')[${index}];
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '${value}');
        input.dispatchEvent(new Event('input', { bubbles: true }));
      })()`);
    }
    await waitFor(
      () =>
        evaluate(`(() => {
        const [dry, wet] = window.sineReadings.slice(-2);
        if (!dry || !wet || dry.magnitudes[1] < 30) return false;
        return Math.abs(20 * Math.log10(wet.magnitudes[1] / dry.magnitudes[1]) + 48) < 1;
      })()`),
      'Středový filtr při 440 Hz nedosáhl skutečného útlumu −48 dB.',
    );
    assert.equal(await evaluate('window.sineStarts'), 1);
    assert.equal(
      await evaluate(
        "document.querySelector('.spectrum select').selectedOptions[0].textContent",
      ),
      'Vlastní',
    );
    await evaluate(
      "document.querySelector('.spectrum .analysis-controls input').click()",
    );
    assert.equal(
      await evaluate("document.querySelectorAll('.eq-point').length"),
      0,
    );
    assert.equal(await evaluate('window.sineStarts'), 1);
    await openTool(evaluate, 'fourier');
    assert.match(
      await evaluate(
        "document.querySelector('#recorder [role=status]').textContent",
      ),
      /pozastavené/,
    );
    await send('Emulation.clearDeviceMetricsOverride');
    await send('Page.reload');
    await waitFor(
      () =>
        evaluate(`performance.getEntriesByType('navigation')[0]?.type === 'reload' &&
        Boolean(document.querySelector('#spectrum-title'))`).catch(() => false),
      'Nahrávka po obnovení okna chybí.',
    );
    await clickVisible(evaluate, 'Výuka');
    await clickVisible(evaluate, 'Co je vlastně zvuk?');
    await clickVisible(evaluate, 'Předchozí část');
    await clickVisible(evaluate, 'Předchozí část');
    assert.match(
      await evaluate(
        "document.querySelector('.course-position p').textContent",
      ),
      /Část 6 z 8/,
    );
  });

  await run(async (evaluate, send) => {
    const profileBeforeTeaching = await evaluate(`({
      progress: localStorage.getItem('sine.education.progress.v1'),
      preferences: localStorage.getItem('sine.preferences.v1'),
    })`);
    await waitFor(
      () =>
        evaluate(
          "document.querySelector('#recorder .signal-details dd')?.textContent === '10 s'",
        ),
      'Test oddělené výukové nahrávky potřebuje původní laboratorní nahrávku.',
    );
    await clickVisible(evaluate, 'Výuka');
    await clickVisible(evaluate, 'Jak počítač zachytí zvuk?');
    await clickVisible(evaluate, 'Předchozí část');
    assert.match(
      await evaluate(
        "document.querySelector('.interactive-lesson').textContent",
      ),
      /Vlastní krátký zvuk/,
    );
    for (const theme of ['dark', ...(screenshots ? ['light'] : [])]) {
      await chooseTheme(evaluate, theme);
      await clickVisible(evaluate, 'Výuka');
      await evaluate(`void (navigator.mediaDevices.getUserMedia = async () => {
        throw new DOMException('Test odmítnutého oprávnění', 'NotAllowedError');
      })`);
      await clickVisible(evaluate, 'Nahrát ukázku');
      await waitFor(
        () =>
          evaluate(
            "document.querySelector('.course-capture [role=alert]')?.textContent?.includes('Syntetická ukázka')",
          ),
        'Výuka nenabídla funkční náhradu po odmítnutí mikrofonu.',
      );
      const reveal = await evaluate(
        `[...document.querySelectorAll('.interactive-lesson button')].some((button) => button.textContent === 'Zobrazit spektrum')`,
      );
      if (reveal) await clickVisible(evaluate, 'Zobrazit spektrum');
      assert.match(
        await evaluate(
          "document.querySelector('.interactive-lesson').textContent",
        ),
        /Syntetická ukázka.*Hz/s,
      );
      await captureCourse(evaluate, send, 'L6-odmitnuty-mikrofon');
      await evaluate(`(() => {
        window.sineTeachingStops = 0;
        navigator.mediaDevices.getUserMedia = async () => {
          const context = new AudioContext();
          const source = context.createOscillator();
          source.frequency.value = 440;
          const output = context.createMediaStreamDestination();
          source.connect(output);
          source.start();
          const [track] = output.stream.getAudioTracks();
          const stop = track.stop.bind(track);
          track.stop = () => {
            window.sineTeachingStops++;
            stop();
            source.stop();
            void context.close();
          };
          await context.resume();
          return output.stream;
        };
      })()`);
      await clickVisible(evaluate, 'Nahrát ukázku');
      await waitFor(
        () =>
          evaluate(
            "document.querySelector('.course-capture [role=status]')?.textContent?.includes('výukové nahrávání')",
          ),
        'Výukový mikrofon nedodal PCM.',
      );
      await captureCourse(evaluate, send, 'L6-vyukove-nahravani');
      await clickVisible(evaluate, 'Ukončit nahrávání');
      await waitFor(
        () =>
          evaluate(
            "Boolean(document.querySelector('.course-capture input[type=checkbox]'))",
          ),
        'Výuková nahrávka nebyla zpracována.',
      );
      assert.equal(await evaluate('window.sineTeachingStops'), 1);
      await captureCourse(evaluate, send, 'L6-hotova-vyukova-nahravka');
      await clickVisible(evaluate, 'Nahrát ukázku');
      await waitFor(
        () =>
          evaluate(
            "document.querySelector('.course-capture [role=status]')?.textContent?.includes('výukové nahrávání')",
          ),
        'Navazující test ukončení nezískal PCM.',
      );
      await selectCoursePart(evaluate, 5);
      await waitFor(
        () => evaluate('window.sineTeachingStops === 2'),
        'Přímý přechod neuvolnil výukový mikrofon.',
      );
      await selectCoursePart(evaluate, 6);
      assert.equal(
        await evaluate(
          "Boolean(document.querySelector('.course-capture input[type=checkbox]'))",
        ),
        false,
      );
      await clickVisible(evaluate, 'Nahrát ukázku');
      await waitFor(
        () =>
          evaluate(
            "document.querySelector('.course-capture [role=status]')?.textContent?.includes('výukové nahrávání')",
          ),
        'Navazující test opuštění Výuky nezískal PCM.',
      );
      await openTool(evaluate, 'recorder');
      await waitFor(
        () => evaluate('window.sineTeachingStops === 3'),
        'Opuštění Výuky neuvolnilo mikrofon.',
      );
      assert.equal(
        await evaluate(
          "document.querySelector('#recorder .signal-details dd')?.textContent",
        ),
        '10 s',
      );
      await clickVisible(evaluate, 'Výuka');
      assert.equal(
        await evaluate(
          "Boolean(document.querySelector('.course-capture input[type=checkbox]'))",
        ),
        false,
      );
    }
    await evaluate(`(() => {
      const values = ${JSON.stringify(profileBeforeTeaching)};
      for (const [key, value] of [
        ['sine.education.progress.v1', values.progress],
        ['sine.preferences.v1', values.preferences],
      ]) {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
      }
    })()`);
  });

  await run(async (evaluate, send) => {
    assert.equal(
      await evaluate('document.documentElement.dataset.theme'),
      'light',
    );
    assert.equal(
      await evaluate("document.querySelector('.overview progress').value"),
      8,
    );
    assert.match(
      await evaluate("document.querySelector('.overview-last').textContent"),
      /Co je vlastně zvuk/,
    );
    await evaluate(
      "document.querySelector('.overview .primary-action').click()",
    );
    assert.match(
      await evaluate(
        "document.querySelector('.course-position p').textContent",
      ),
      /Část 6 z 8.*Dokončené části 8 z 8/,
    );
    await clickVisible(evaluate, 'Zpět na výukovou cestu');
    await chooseTheme(evaluate, 'dark');
    await waitFor(
      () => evaluate("Boolean(document.querySelector('#spectrum-title'))"),
      'Nahrávka po restartu chybí.',
    );
    await openTool(evaluate, 'recorder');
    await evaluate(
      `localStorage.setItem('sine.desktop.smoke.unrelated', 'preserve')`,
    );
    await openTool(evaluate, 'physics');
    await clickVisible(evaluate, 'Výuka');
    assert.equal(
      await evaluate(
        "document.querySelector('.education-module progress').value",
      ),
      8,
    );
    await clickVisible(evaluate, 'Jak můžeme změnit zvuk?');
    assert.match(
      await evaluate(
        "document.querySelector('#education-quiz-title').textContent",
      ),
      /1 z 4/,
    );
    await clickVisible(evaluate, 'Zpět na výukovou cestu');
    await clickVisible(evaluate, 'Resetovat výukový pokrok');
    await clickVisible(evaluate, 'Zrušit reset');
    assert.equal(
      await evaluate(
        "document.querySelector('.education-module progress').value",
      ),
      8,
    );
    await clickVisible(evaluate, 'Resetovat výukový pokrok');
    await clickVisible(evaluate, 'Potvrdit smazání pokroku');
    assert.equal(
      await evaluate(
        "document.querySelector('.education-module progress').value",
      ),
      0,
    );
    assert.equal(
      await evaluate("localStorage.getItem('sine.education.progress.v1')"),
      null,
    );
    assert.equal(
      await evaluate("localStorage.getItem('sine.desktop.smoke.unrelated')"),
      'preserve',
    );
    assert.equal(
      await evaluate("Boolean(document.querySelector('#spectrum-title'))"),
      true,
    );
    await openTool(evaluate, 'recorder');
    await installEqualizerPointer(evaluate);
    await evaluate(`(() => {
      const selector = document.querySelector('.spectrum select');
      selector.value = '2';
      selector.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
    for (const [width, values, names, targets, pointerType] of [
      [
        320,
        [1000, 6, 1000, 6, 1000, 6],
        ['Basy', 'Středy', 'Výšky'],
        [0, 1, 2],
        'touch',
      ],
      [900, [1000, 6, 1120, 6, 4000, 6], ['Basy', 'Středy'], [0, 1], 'mouse'],
    ]) {
      await send('Emulation.setDeviceMetricsOverride', {
        width,
        height: 760,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await checkCharts(evaluate, 'recorder', width);
      for (const index of targets) {
        for (const [field, value] of values.entries()) {
          await evaluate(`window.eqPointer.setField(${field}, ${value})`);
          await evaluate('document.activeElement.blur()');
        }
        const start = await evaluate('window.eqPointer.fields()');
        assert.deepEqual(start, values);
        const initial = await evaluate(
          `window.eqPointer.begin(...window.eqPointer.hit(0, 1), '${pointerType}')`,
        );
        assert.ok(!initial.captured);
        assert.equal(
          await evaluate('document.activeElement.textContent'),
          names[0],
        );
        assert.deepEqual(
          await evaluate(
            "Array.from(document.querySelectorAll('.eq-overlap-picker button'), (button) => button.textContent)",
          ),
          names,
        );
        if (width === 900) {
          const leftX = await evaluate('window.eqPointer.hit(0)[0]');
          const rightX = await evaluate('window.eqPointer.hit(1)[0]');
          assert.ok(
            rightX > leftX,
            'Body při částečném překrytí mají stejný střed.',
          );
        }
        await evaluate(
          `document.querySelectorAll('.eq-overlap-picker button')[${index}].click()`,
        );
        assert.equal(
          await evaluate('document.activeElement.dataset.eqBand'),
          String(index),
        );
        assert.deepEqual(await evaluate('window.eqPointer.fields()'), start);
        await beginEqualizerDrag(
          evaluate,
          index,
          index === 0 ? -32 : 32,
          18,
          pointerType,
        );
        await finishEqualizerDrag(
          evaluate,
          'pointerup',
          index === 0 ? -32 : 32,
          18,
        );
      }
    }
    const beforeKey = await evaluate('window.eqPointer.fields()');
    await evaluate(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'ArrowUp', bubbles: true, cancelable: true,
    }))`);
    const afterKey = await evaluate('window.eqPointer.fields()');
    beforeKey[3] = Math.round((beforeKey[3] + 1) * 10) / 10;
    assert.deepEqual(afterKey, beforeKey);
    await evaluate(
      `[...document.querySelectorAll('button')].find((button) => button.textContent === 'Smazat nahrávku').click()`,
    );
    await waitFor(
      () =>
        evaluate(
          `!document.querySelector('#spectrum-title') && !document.querySelector('[aria-live="polite"]')`,
        ),
      'Smazání se nedokončilo.',
    );
    assert.equal(
      await evaluate(
        "document.querySelector('[role=alert]')?.textContent ?? ''",
      ),
      '',
    );
  });

  await run(async (evaluate) => {
    await waitFor(
      () =>
        evaluate(
          `!document.body.textContent.includes('Kontroluji uloženou nahrávku')`,
        ),
      'Uložená data se neověřila.',
    );
    assert.equal(
      await evaluate("Boolean(document.querySelector('#spectrum-title'))"),
      false,
    );
    assert.equal(
      await evaluate(
        "document.querySelector('[role=alert]')?.textContent ?? ''",
      ),
      '',
    );
  });
  console.log(
    'SINE funguje bez sítě: lekce, kvízy, obnova a reset pokroku, fyzikální simulace, výukové předvolby, AudioWorklet, uložení, obnovení okna, restart a smazání ověřeny se syntetickým vstupem.',
  );
} finally {
  await rm(profile, { recursive: true, force: true });
}
