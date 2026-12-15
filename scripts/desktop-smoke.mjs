import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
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

async function run(check) {
  const portFile = join(profile, 'DevToolsActivePort');
  await rm(portFile, { force: true });
  const app = spawn(
    executable,
    [
      `--user-data-dir=${profile}`,
      '--remote-debugging-port=0',
      '--proxy-server=http://127.0.0.1:9',
      '--proxy-bypass-list=<-loopback>',
    ],
    {
      stdio: ['ignore', 'ignore', 'inherit'],
    },
  );
  const stopped = once(app, 'exit');
  const deadline = setTimeout(() => {
    console.error('Časový limit smoke testu Electronu vypršel.');
    socket?.close();
    app.kill('SIGKILL');
  }, 50_000);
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
          reject(new Error(`Electron neodpověděl na ${method}.`));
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
      () => evaluate(`document.querySelector('h1')?.textContent === 'SINE'`),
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

async function checkCharts(evaluate, panel, width) {
  await evaluate(`document.querySelector('#tab-${panel}').click()`);
  await waitFor(
    () =>
      evaluate(`(() => {
        const canvases = [...document.querySelectorAll('#${panel} canvas')];
        return canvases.length > 0 && canvases.every((canvas) =>
          canvas.clientWidth > 0 && canvas.width === canvas.clientWidth);
      })()`),
    `Grafy panelu ${panel} se nevešly do rozměrů okna.`,
  );
  const view = await evaluate(`(() => {
    const panel = document.querySelector('#${panel}');
    const styles = getComputedStyle(document.documentElement);
    const canvases = [...panel.querySelectorAll('canvas')];
    return {
      width: document.documentElement.scrollWidth,
      page: styles.backgroundColor,
      scheme: styles.colorScheme,
      plots: canvases.every((canvas) => {
        if (getComputedStyle(canvas).backgroundColor !== 'rgb(255, 255, 255)') return false;
        const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
        for (let index = 0; index < data.length; index += 4) {
          const brightness = 0.21 * data[index] + 0.72 * data[index + 1] + 0.07 * data[index + 2];
          if (255 - (255 - brightness) * data[index + 3] / 255 < 150) return true;
        }
        return false;
      }),
    };
  })()`);
  assert.equal(view.page, 'rgb(255, 255, 255)');
  assert.equal(view.scheme, 'light');
  assert.ok(view.width <= width, `Panel ${panel} přetéká při ${width} px.`);
  assert.ok(view.plots, `Panel ${panel} nezobrazuje čitelné křivky na bílé.`);
}

try {
  await run(async (evaluate, send) => {
    // Replace only the microphone with a 440 Hz test source. The packaged
    // renderer still executes its actual capture, worklet and IndexedDB code.
    await evaluate(`(() => {
      navigator.mediaDevices.getUserMedia = async () => {
        const context = new AudioContext();
        const oscillator = context.createOscillator();
        const output = context.createMediaStreamDestination();
        oscillator.frequency.value = 440;
        oscillator.connect(output);
        oscillator.start();
        const [track] = output.stream.getAudioTracks();
        const stop = track.stop.bind(track);
        track.stop = () => { stop(); oscillator.stop(); void context.close(); };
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
          `document.querySelector('#spectrum-title') && !document.querySelector('[aria-live="polite"]') && document.querySelector('.signal-details')?.textContent`,
        ),
      'PCM se neuložilo.',
    );
    assert.match(
      await evaluate("document.querySelector('.signal-details').textContent"),
      /Počet kanálů1/,
    );
    const details = await evaluate(`Array.from(
      document.querySelectorAll('.signal-details dd'),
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
      for (const panel of ['recorder', 'fourier', 'synthesis', 'equalizer'])
        await checkCharts(evaluate, panel, width);
    }
    await evaluate(`(() => {
      const current = document.querySelector('#tab-equalizer');
      current.focus();
      current.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    })()`);
    assert.equal(
      await evaluate(
        "document.activeElement.id === 'tab-recorder' && document.activeElement.getAttribute('aria-selected') === 'true'",
      ),
      true,
    );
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

    await evaluate("document.querySelector('#tab-fourier').click()");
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
    assert.equal(selection.outline, 'rgb(21, 86, 154)');
    assert.ok(selection.width >= 2);
    assert.notEqual(selection.position, from);
    await evaluate("document.querySelector('#tab-equalizer').click()");
    await evaluate(`(() => {
      const preset = document.querySelector('#equalizer select');
      preset.value = '2';
      preset.dispatchEvent(new Event('change', { bubbles: true }));
      [...document.querySelectorAll('#equalizer button')]
        .find((button) => button.textContent === 'Přehrát upravený zvuk').click();
    })()`);
    assert.equal(
      await evaluate(
        "document.querySelector('#equalizer button[aria-pressed=true]')?.textContent",
      ),
      'Přehrát upravený zvuk',
    );
    await evaluate("document.querySelector('#tab-recorder').click()");
    assert.equal(
      await evaluate(
        "document.querySelector('#equalizer button[aria-pressed=true]')",
      ),
      null,
    );
    await send('Emulation.clearDeviceMetricsOverride');
    await send('Page.reload');
    await waitFor(
      () =>
        evaluate(`performance.getEntriesByType('navigation')[0]?.type === 'reload' &&
        Boolean(document.querySelector('#spectrum-title'))`).catch(() => false),
      'Nahrávka po obnovení okna chybí.',
    );
  });

  await run(async (evaluate) => {
    await waitFor(
      () => evaluate("Boolean(document.querySelector('#spectrum-title'))"),
      'Nahrávka po restartu chybí.',
    );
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
    'SINE funguje bez sítě: AudioWorklet, uložení, obnovení okna, restart a smazání ověřeny se syntetickým vstupem.',
  );
} finally {
  await rm(profile, { recursive: true, force: true });
}
