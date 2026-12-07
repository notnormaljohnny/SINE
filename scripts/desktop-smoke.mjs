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
      () => evaluate(`document.querySelector('progress')?.value < 4.9`),
      'AudioWorklet nedodal skutečné PCM.',
    );
    await evaluate(
      `[...document.querySelectorAll('button')].find((button) => button.textContent === 'Zastavit nahrávání').click()`,
    );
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
