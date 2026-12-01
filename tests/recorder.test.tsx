// @vitest-environment jsdom
import { act, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Recorder from '../src/features/recorder/Recorder';
import { microphonePcm } from '../src/dsp/pcm';

class Track extends EventTarget {
  readyState = 'live';
  stop = vi.fn(() => {
    this.readyState = 'ended';
  });
}

function audioBuffer(frameCount: number, sampleRate = 32000) {
  const channels = [
    new Float32Array(frameCount).fill(0.25),
    new Float32Array(frameCount).fill(-0.5),
  ];
  return {
    length: frameCount,
    sampleRate,
    numberOfChannels: channels.length,
    getChannelData: (index: number) => channels[index],
  } as AudioBuffer;
}

class RecorderApi extends EventTarget {
  static isTypeSupported = vi.fn((type: string) => type === 'audio/mp4');
  mimeType: string;
  static current: RecorderApi;
  static empty = false;
  start = vi.fn();
  stop = vi.fn(() => {
    queueMicrotask(() => {
      const event = new Event('dataavailable');
      Object.defineProperty(event, 'data', {
        value: new Blob(RecorderApi.empty ? [] : ['audio'], {
          type: this.mimeType,
        }),
      });
      this.dispatchEvent(event);
      this.dispatchEvent(new Event('stop'));
    });
  });
  constructor(_stream: MediaStream, options?: MediaRecorderOptions) {
    super();
    this.mimeType = options?.mimeType ?? '';
    RecorderApi.current = this;
  }
}

const resume = vi.fn();
const close = vi.fn();
const decode = vi.fn();
const makeBuffer = vi.fn(audioBuffer);
const node = {
  onended: null as (() => void) | null,
  connect: vi.fn(),
  disconnect: vi.fn(),
  start: vi.fn(),
  stop: vi.fn(),
};

class Context {
  state = 'running';
  destination = {};
  resume = resume;
  close = close;
  decodeAudioData = decode;
  createBuffer(channelCount: number, frameCount: number, sampleRate: number) {
    expect(channelCount).toBe(2);
    return makeBuffer(frameCount, sampleRate);
  }
  createBufferSource() {
    return node;
  }
}

describe('modul nahrávání v DOM', () => {
  let track: Track;
  let getUserMedia: ReturnType<typeof vi.fn>;
  let container: HTMLDivElement;
  let root: Root | undefined;

  function status() {
    return container.querySelector('[role=status]')?.textContent;
  }

  function button(label: string) {
    const element = Array.from(container.querySelectorAll('button')).find(
      (candidate) => candidate.textContent === label,
    );
    if (!element) throw new Error(`Chybí tlačítko: ${label}`);
    return element;
  }

  async function click(label: string) {
    await act(async () => button(label).click());
  }

  beforeEach(async () => {
    vi.clearAllMocks();
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.stubGlobal('isSecureContext', true);
    vi.stubGlobal('MediaRecorder', RecorderApi);
    vi.stubGlobal('AudioContext', Context);
    vi.stubGlobal(
      'Blob',
      class extends Blob {
        async arrayBuffer() {
          return Uint8Array.of(1).buffer;
        }
      },
    );
    RecorderApi.empty = false;
    track = new Track();
    getUserMedia = vi.fn().mockResolvedValue({ getTracks: () => [track] });
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
    resume.mockResolvedValue(undefined);
    close.mockResolvedValue(undefined);
    decode.mockResolvedValue(audioBuffer(16001));
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    await act(async () =>
      root?.render(
        <StrictMode>
          <Recorder />
        </StrictMode>,
      ),
    );
  });

  afterEach(async () => {
    await act(async () => root?.unmount());
    container.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('čeká na vědomý klik, zobrazí žádost a brání duplicitnímu přístupu', async () => {
    let permit!: (stream: unknown) => void;
    getUserMedia.mockImplementation(
      () =>
        new Promise((resolve) => {
          permit = resolve;
        }),
    );
    expect(status()).toBe('Připraveno k nahrávání.');
    expect(getUserMedia).not.toHaveBeenCalled();
    const start = button('Spustit nahrávání');
    await act(async () => {
      start.click();
      start.click();
    });
    expect(status()).toBe('Čeká se na oprávnění k mikrofonu.');
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(getUserMedia).toHaveBeenCalledWith({
      audio: {
        echoCancellation: { ideal: false },
        noiseSuppression: { ideal: false },
        autoGainControl: { ideal: false },
      },
      video: false,
    });
    await act(async () => permit({ getTracks: () => [track] }));
    expect(status()).toBe('Probíhá nahrávání.');
    expect(RecorderApi.current.mimeType).toBe('audio/mp4');
  });

  it('ručně zastaví, uvolní mikrofon a přehraje skutečná PCM data', async () => {
    await click('Spustit nahrávání');
    await click('Zastavit nahrávání');
    expect(RecorderApi.current.stop).toHaveBeenCalledTimes(1);
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(status()).toBe('Nahrávka je připravena.');
    expect(container.textContent).toMatch(/32\s000 Hz/);
    expect(container.textContent).toMatch(/16\s001/);
    expect(container.textContent).toContain('Počet kanálů2');
    await click('Přehrát nahrávku');
    expect(status()).toBe('Probíhá přehrávání.');
    expect(node.start).toHaveBeenCalledTimes(1);
    expect(makeBuffer).toHaveBeenCalledWith(16001, 32000);
    const playbackBuffer = (node as typeof node & { buffer: AudioBuffer })
      .buffer;
    expect(playbackBuffer.getChannelData(1)[16000]).toBe(-0.5);
    await click('Zastavit přehrávání');
    expect(node.stop).toHaveBeenCalledTimes(1);
    expect(status()).toBe('Nahrávka je připravena.');
    await click('Přehrát nahrávku');
    await act(async () => node.onended?.());
    expect(status()).toBe('Nahrávka je připravena.');
    await click('Smazat nahrávku');
    expect(container.querySelector('dl')).toBeNull();
    await click('Spustit nahrávání');
    expect(getUserMedia).toHaveBeenCalledTimes(2);
  });

  it('zastaví po 5000 ms a vynutí horní mez na dekódovaných vzorcích', async () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
    });
    decode.mockResolvedValue(audioBuffer(165000));
    await click('Spustit nahrávání');
    await act(async () => vi.advanceTimersByTimeAsync(4999));
    expect(RecorderApi.current.stop).not.toHaveBeenCalled();
    await act(async () => vi.advanceTimersByTimeAsync(1));
    expect(RecorderApi.current.stop).toHaveBeenCalledTimes(1);
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(container.textContent).toMatch(/160\s000/);
    expect(container.textContent).toContain('Délka5 s');
  });

  it.each([
    ['NotAllowedError', /zamítnut/],
    ['NotFoundError', /nebyl nalezen/],
    ['NotReadableError', /nepodařilo otevřít/],
  ])('ukáže srozumitelnou chybu %s', async (name, message) => {
    getUserMedia.mockRejectedValue(new DOMException('', name));
    await click('Spustit nahrávání');
    expect(container.querySelector('[role=alert]')?.textContent).toMatch(
      message,
    );
    expect(button('Spustit nahrávání').disabled).toBe(false);
  });

  it.each([
    ['isSecureContext', false, /HTTPS/],
    ['MediaRecorder', undefined, /nepodporuje/],
  ])('ověří %s před žádostí o mikrofon', async (key, value, message) => {
    vi.stubGlobal(key, value);
    await click('Spustit nahrávání');
    expect(container.querySelector('[role=alert]')?.textContent).toMatch(
      message,
    );
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it.each(['blob', 'pcm', 'decode'])(
    'odmítne neplatný výsledek %s',
    async (failure) => {
      if (failure === 'blob') RecorderApi.empty = true;
      if (failure === 'pcm') decode.mockResolvedValue(audioBuffer(0));
      if (failure === 'decode')
        decode.mockRejectedValue(new Error('unsupported codec'));
      await click('Spustit nahrávání');
      await click('Zastavit nahrávání');
      expect(status()).toBe('Došlo k chybě.');
      expect(container.querySelector('dl')).toBeNull();
      expect(track.stop).toHaveBeenCalledTimes(1);
      if (failure !== 'blob') expect(close).toHaveBeenCalledTimes(1);
    },
  );

  it('ošetří přerušení streamu', async () => {
    await click('Spustit nahrávání');
    await act(async () => track.dispatchEvent(new Event('ended')));
    expect(container.querySelector('[role=alert]')?.textContent).toMatch(
      /přerušilo/,
    );
    expect(track.stop).toHaveBeenCalledTimes(1);
  });

  it('po zrušení žádosti neotevře druhý stream během stejného dialogu', async () => {
    let permit!: (stream: unknown) => void;
    getUserMedia.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          permit = resolve;
        }),
    );
    await click('Spustit nahrávání');
    await click('Zrušit');
    await click('Spustit nahrávání');
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[role=alert]')?.textContent).toMatch(
      /předchozí žádosti/,
    );
    await act(async () => permit({ getTracks: () => [track] }));
    expect(track.stop).toHaveBeenCalledTimes(1);
  });

  it('po selhání přehrání zachová nahrávku pro další pokus', async () => {
    await click('Spustit nahrávání');
    await click('Zastavit nahrávání');
    resume.mockRejectedValueOnce(new Error('blocked'));
    await click('Přehrát nahrávku');
    expect(container.querySelector('[role=alert]')?.textContent).toMatch(
      /Přehrávání selhalo/,
    );
    expect(container.querySelector('dl')).not.toBeNull();
    expect(node.start).not.toHaveBeenCalled();
    await click('Přehrát nahrávku');
    expect(status()).toBe('Probíhá přehrávání.');
  });

  it('uvolní pozdě získaný mikrofon po odpojení komponenty', async () => {
    let permit!: (stream: unknown) => void;
    getUserMedia.mockImplementation(
      () =>
        new Promise((resolve) => {
          permit = resolve;
        }),
    );
    await click('Spustit nahrávání');
    await act(async () => root?.unmount());
    root = undefined;
    await act(async () => permit({ getTracks: () => [track] }));
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(decode).not.toHaveBeenCalled();
  });
});

it('kopíruje samostatné kanály, zachovává vzorkovací frekvenci a omezuje délku', () => {
  const buffer = audioBuffer(65, 12.5);
  const pcm = microphonePcm(buffer);
  expect(pcm).toMatchObject({
    sampleRate: 12.5,
    channelCount: 2,
    frameCount: 62,
    duration: 4.96,
    source: 'microphone',
  });
  expect(pcm.channels).toEqual([
    new Float32Array(62).fill(0.25),
    new Float32Array(62).fill(-0.5),
  ]);
  buffer.getChannelData(0)[0] = 0;
  expect(pcm.channels[0][0]).toBe(0.25);
  buffer.getChannelData(0)[0] = Number.NaN;
  expect(() => microphonePcm(buffer)).toThrow(/neplatné vzorky/);
});
