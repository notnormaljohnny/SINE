// @vitest-environment jsdom
import { Blob as NodeBlob } from 'node:buffer';
import { act, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { microphonePcm, monoPcm, type PcmSignal } from '../src/dsp/pcm';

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
  static delayStart = false;
  start = vi.fn(() => {
    if (!RecorderApi.delayStart)
      queueMicrotask(() => this.dispatchEvent(new Event('start')));
    if (!RecorderApi.empty) queueMicrotask(() => this.emitData([1, 2]));
  });
  stop = vi.fn(() => {
    queueMicrotask(() => {
      expect(this.stream.getTracks()[0].readyState).toBe('live');
      this.emitData(RecorderApi.empty ? [] : [3, 4]);
      this.dispatchEvent(new Event('stop'));
    });
  });
  emitData(bytes: number[]) {
    const event = new Event('dataavailable');
    Object.defineProperty(event, 'data', {
      value: new Blob([Uint8Array.from(bytes)], { type: this.mimeType }),
    });
    this.dispatchEvent(event);
  }
  constructor(
    private stream: MediaStream,
    options?: MediaRecorderOptions,
  ) {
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
  loop: false,
  onended: null as (() => void) | null,
  connect: vi.fn(),
  disconnect: vi.fn(),
  start: vi.fn(),
  stop: vi.fn(),
};

const analyser = {
  fftSize: 1024,
  getFloatTimeDomainData: vi.fn((samples: Float32Array) => {
    samples[0] = 0.75;
  }),
  disconnect: vi.fn(),
};
const liveSource = { connect: vi.fn(), disconnect: vi.fn() };
const drawing = {
  clearRect: vi.fn(),
  fillRect: vi.fn(),
  bezierCurveTo: vi.fn(),
  beginPath: vi.fn(),
  moveTo: vi.fn(),
  lineTo: vi.fn(),
  stroke: vi.fn(),
  closePath: vi.fn(),
  fill: vi.fn(),
};
const raf = vi.fn<(callback: FrameRequestCallback) => number>(() => 123);
const cancelFrame = vi.fn();
const resizeCallbacks = new Map<Element, () => void>();

let audioTime = 0;
const outputTimestamp = vi.fn<() => AudioTimestamp | undefined>();

class Context {
  get currentTime() {
    return audioTime;
  }
  getOutputTimestamp = outputTimestamp;
  state = 'running';
  destination = {};
  resume = resume;
  close = close;
  decodeAudioData = decode;
  createBuffer(channelCount: number, frameCount: number, sampleRate: number) {
    expect(channelCount).toBe(1);
    return makeBuffer(frameCount, sampleRate);
  }
  createMediaStreamSource() {
    return liveSource;
  }
  createAnalyser() {
    return analyser;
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
  let stored: PcmSignal | undefined;
  const storage = {
    load: vi.fn(async () => stored),
    save: vi.fn(async (pcm: PcmSignal) => {
      stored = pcm;
    }),
    remove: vi.fn(async () => {
      stored = undefined;
    }),
  };

  function render() {
    return act(async () =>
      root?.render(
        <StrictMode>
          <App storage={storage} />
        </StrictMode>,
      ),
    );
  }

  function status() {
    return container.querySelector('[role=status]')?.textContent;
  }

  function button(label: string) {
    const element = Array.from(container.querySelectorAll('button')).find(
      (candidate) =>
        !candidate.closest('[hidden]') && candidate.textContent === label,
    );
    if (!element) throw new Error(`Chybí tlačítko: ${label}`);
    return element;
  }

  async function click(label: string) {
    if (
      [
        'Fyzika zvuku',
        'Nahrávání a spektrum',
        'Fourierův rozklad',
        'Skládání vln',
      ].includes(label) &&
      container.querySelector('#nav-lab')?.getAttribute('aria-current') !==
        'page'
    ) {
      await act(async () => button('Laboratoř').click());
    }
    await act(async () => button(label).click());
  }

  beforeEach(async () => {
    vi.clearAllMocks();
    document.documentElement.style.setProperty('--data-1', '#87c4f6');
    document.documentElement.style.setProperty('--data-filtered', '#ffad9d');
    document.documentElement.style.setProperty('--data-2', '#c9b5ed');
    resizeCallbacks.clear();
    stored = undefined;
    audioTime = 0;
    outputTimestamp.mockReset();
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.stubGlobal('isSecureContext', true);
    vi.stubGlobal('MediaRecorder', RecorderApi);
    vi.stubGlobal('AudioContext', Context);
    vi.stubGlobal('Blob', NodeBlob);
    vi.stubGlobal('requestAnimationFrame', raf);
    vi.stubGlobal('cancelAnimationFrame', cancelFrame);
    vi.stubGlobal(
      'ResizeObserver',
      class {
        private target?: Element;
        constructor(private callback: () => void) {}
        observe(target: Element) {
          this.target = target;
          resizeCallbacks.set(target, this.callback);
        }
        disconnect() {
          if (this.target) resizeCallbacks.delete(this.target);
        }
      },
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      drawing as unknown as CanvasRenderingContext2D,
    );
    RecorderApi.delayStart = false;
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
    await render();
    await click('Nahrávání a spektrum');
    raf.mockClear();
    cancelFrame.mockClear();
  });

  afterEach(async () => {
    await act(async () => root?.unmount());
    container.remove();
    document.documentElement.removeAttribute('style');
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('uvolní vstup při zrušení inicializace bez pozdního startu nebo fallbacku', async () => {
    let finishModule!: () => void;
    const addModule = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finishModule = resolve;
        }),
    );
    const createSource = vi.fn();
    vi.stubGlobal(
      'AudioContext',
      class extends Context {
        sampleRate = 1000;
        audioWorklet = { addModule };
        createMediaStreamSource = createSource;
      },
    );
    const createRecorder = vi.fn();
    const createWorklet = vi.fn();
    vi.stubGlobal('AudioWorkletNode', createWorklet);
    vi.stubGlobal('MediaRecorder', createRecorder);
    await click('Spustit nahrávání');
    expect(status()).toBe('Připravuji mikrofon.');
    expect(container.querySelector('progress')).toBeNull();
    expect(container.textContent).not.toContain('Zastavit nahrávání');
    await click('Zrušit');
    expect(status()).toBe('Připraveno k nahrávání.');
    expect(track.stop).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledOnce();
    await act(async () => finishModule());
    expect(createSource).not.toHaveBeenCalled();
    expect(createWorklet).not.toHaveBeenCalled();
    expect(createRecorder).not.toHaveBeenCalled();
  });

  it.each([true, false])(
    'po selhání addModule zkusí MediaRecorder, pokud je dostupný (%s)',
    async (available) => {
      const addModule = vi
        .fn()
        .mockRejectedValue(new Error('module unavailable'));
      vi.stubGlobal(
        'AudioContext',
        class extends Context {
          sampleRate = 1000;
          audioWorklet = { addModule };
          createMediaStreamSource(): never {
            throw new Error('analyser unavailable');
          }
        },
      );
      const createWorklet = vi.fn();
      vi.stubGlobal('AudioWorkletNode', createWorklet);
      if (!available) vi.stubGlobal('MediaRecorder', undefined);
      await click('Spustit nahrávání');
      expect(getUserMedia).toHaveBeenCalledOnce();
      expect(addModule).toHaveBeenCalledOnce();
      expect(createWorklet).not.toHaveBeenCalled();
      if (available) {
        expect(status()).toBe('Probíhá nahrávání.');
        expect(close).toHaveBeenCalledTimes(2);
        expect(track.stop).not.toHaveBeenCalled();
        expect(container.textContent).toContain('Živý náhled není dostupný.');
        expect(container.querySelector('#recorder canvas')).toBeNull();
        await click('Zastavit nahrávání');
        expect(status()).toBe('Nahrávka je připravena.');
        expect(container.querySelector('#recorder canvas')).not.toBeNull();
        expect(new Uint8Array(decode.mock.calls[0][0])).toEqual(
          Uint8Array.of(1, 2, 3, 4),
        );
      } else {
        expect(container.querySelector('[role=alert]')?.textContent).toMatch(
          /nepodporuje MediaRecorder/,
        );
        expect(decode).not.toHaveBeenCalled();
        expect(close).toHaveBeenCalledOnce();
      }
      expect(track.stop).toHaveBeenCalledOnce();
    },
  );

  it.each([false, true])(
    'vykreslí PCM, uvolní prostředky a při chybě za běhu nepřejde na MediaRecorder (%s)',
    async (failDuringCapture) => {
      const createRecorder = vi.fn();
      vi.stubGlobal('MediaRecorder', createRecorder);
      const port = {
        onmessage: null as
          ((event: { data: Float32Array | 'done' }) => void) | null,
        close: vi.fn(),
        postMessage: vi.fn(),
      };
      const closeContext = vi.fn().mockResolvedValue(undefined);
      const input = { connect: vi.fn(), disconnect: vi.fn() };
      const output = {};
      const connect = vi.fn();
      const disconnect = vi.fn();
      const addModule = vi.fn().mockResolvedValue(undefined);
      vi.stubGlobal(
        'AudioContext',
        class {
          state = 'running';
          sampleRate = 1000;
          destination = output;
          audioWorklet = { addModule };
          resume = vi.fn().mockResolvedValue(undefined);
          close = closeContext;
          createMediaStreamSource() {
            return input;
          }
        },
      );
      vi.stubGlobal(
        'AudioWorkletNode',
        class {
          port = port;
          connect = connect;
          disconnect = disconnect;
        },
      );
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
      await click('Spustit nahrávání');
      expect(addModule).toHaveBeenCalledWith('/pcm-recorder.js');
      expect(input.connect).toHaveBeenCalledTimes(1);
      expect(connect).toHaveBeenCalledWith(output);
      expect(status()).toBe('Připravuji mikrofon.');
      expect(container.querySelector('progress')).toBeNull();
      expect(container.textContent).not.toContain('Zastavit nahrávání');
      await act(async () => port.onmessage?.({ data: Float32Array.of(0.01) }));
      expect(status()).toBe('Probíhá nahrávání.');
      expect(
        container.querySelector('#recorder figcaption')?.textContent,
      ).toMatch(/Živý průběh zachycených vzorků/);
      const progress = () => container.querySelector('progress')?.value;
      expect(progress()).toBe(10);
      expect(
        container.querySelector('#recorder .waveform-axis')?.textContent,
      ).toBe('0 s2 s4 s6 s8 s10 s');
      const canvas = container.querySelector('#recorder canvas')!;
      Object.defineProperty(canvas, 'clientWidth', { value: 500 });
      const frame = () => raf.mock.lastCall?.[0](performance.now());
      drawing.clearRect.mockClear();
      drawing.moveTo.mockClear();
      await act(async () =>
        port.onmessage?.({ data: new Float32Array(999).fill(0.01) }),
      );
      expect(drawing.clearRect).not.toHaveBeenCalled();
      frame();
      expect(drawing.clearRect).toHaveBeenCalledTimes(1);
      expect(drawing.moveTo.mock.lastCall?.[0]).toBeCloseTo(49.5);
      frame();
      expect(drawing.clearRect).toHaveBeenCalledTimes(1);
      await act(async () => vi.advanceTimersByTimeAsync(100));
      expect(progress()).toBe(9);
      await act(async () => {
        port.onmessage?.({ data: new Float32Array(1000).fill(-0.02) });
        port.onmessage?.({ data: new Float32Array(1000).fill(-0.01) });
      });
      frame();
      expect(drawing.clearRect).toHaveBeenCalledTimes(2);
      expect(drawing.moveTo.mock.lastCall?.[0]).toBeCloseTo(149.5);
      await act(async () => vi.advanceTimersByTimeAsync(100));
      expect(progress()).toBe(7);
      if (failDuringCapture) {
        await act(async () =>
          port.onmessage?.({ data: Float32Array.of(Number.NaN) }),
        );
        expect(container.querySelector('[role=alert]')?.textContent).toMatch(
          /PCM/,
        );
        expect(createRecorder).not.toHaveBeenCalled();
        expect(decode).not.toHaveBeenCalled();
        expect(track.stop).toHaveBeenCalledOnce();
        expect(port.close).toHaveBeenCalledOnce();
        expect(closeContext).toHaveBeenCalledOnce();
        return;
      }
      await click('Zastavit nahrávání');
      expect(port.postMessage).toHaveBeenCalledWith('stop');
      expect(cancelFrame).toHaveBeenCalledWith(123);
      await act(async () => port.onmessage?.({ data: 'done' }));
      expect(status()).toBe('Nahrávka je připravena.');
      expect(container.textContent).toContain('Délka3 s');
      expect(
        container.querySelector('#recorder figcaption')?.textContent,
      ).toMatch(/celé nahrávky.*automatické měřítko/);
      expect(decode).not.toHaveBeenCalled();
      expect(track.stop).toHaveBeenCalledTimes(1);
      expect(input.disconnect).toHaveBeenCalledTimes(1);
      expect(disconnect).toHaveBeenCalledTimes(1);
      expect(port.close).toHaveBeenCalledTimes(1);
      expect(closeContext).toHaveBeenCalledTimes(1);
    },
  );

  it.each(['ručně', 'přirozeně'])(
    'sleduje výstupní audio hodiny a ukončí spektrum (%s)',
    async (ending) => {
      const rate = 32000;
      const buffer = audioBuffer(16000, rate);
      const signal = Float32Array.from(
        { length: 16000 },
        (_, frame) =>
          0.6 *
          Math.sin((2 * Math.PI * (frame < 8000 ? 440 : 880) * frame) / rate),
      );
      for (let channel = 0; channel < 2; channel++)
        buffer.getChannelData(channel).set(signal);
      decode.mockResolvedValueOnce(buffer);
      await click('Spustit nahrávání');
      expect(container.querySelector('#spectrum-title')).toBeNull();
      await click('Zastavit nahrávání');
      const chart = container.querySelector('.spectrum canvas')!;
      Object.defineProperties(chart, {
        clientWidth: { value: 640 },
        clientHeight: { value: 100 },
      });
      expect(container.querySelector('#spectrum-title')?.textContent).toBe(
        'Frekvenční spektrum',
      );
      expect(container.querySelectorAll('#recorder canvas')).toHaveLength(2);
      expect(container.querySelector('#decomposition-title')).not.toBeNull();
      expect(
        container.querySelector('.spectrum figcaption')?.textContent,
      ).toMatch(/128\s*ms/);

      audioTime = 10;
      raf.mockClear();
      cancelFrame.mockClear();
      await click('Přehrát nahrávku');
      expect(node.start).toHaveBeenCalledExactlyOnceWith(10, 0);
      expect(
        container.querySelector('.spectrum figcaption')?.textContent,
      ).toMatch(/Živý analyzér/);

      function plotAt(outputTime: number, animationTime: number) {
        // Render time can be ahead of the sound already sent to the output.
        audioTime = 10.49;
        outputTimestamp.mockReturnValue({
          contextTime: outputTime,
          performanceTime: performance.now(),
        });
        drawing.lineTo.mockClear();
        raf.mock.lastCall?.[0](animationTime);
        const peaks = drawing.lineTo.mock.calls.filter(
          ([x, y]) => x > 0 && x < 640 && y < 12,
        );
        expect(peaks.length).toBeGreaterThan(0);
        return peaks.map(([x]) => x);
      }
      const x = (frequency: number) =>
        (640 * Math.log(frequency / 20)) / Math.log(16000 / 20);
      vi.spyOn(chart, 'getBoundingClientRect').mockReturnValue({
        left: 0,
        width: 640,
      } as DOMRect);
      const guide = container.querySelector<HTMLElement>('.spectrum-guide')!;
      chart.dispatchEvent(new MouseEvent('pointermove', { clientX: x(440) }));

      const first = plotAt(10.1, 100);
      expect(guide.hidden).toBe(false);
      const binX = (parseFloat(guide.style.left) * 640) / 100;
      const firstY = parseFloat(guide.style.top);
      expect(
        drawing.lineTo.mock.calls.some(
          ([x, y]) =>
            Math.abs(x - binX) < 0.001 && Math.abs(y - firstY) < 0.001,
        ),
      ).toBe(true);
      expect(container.querySelector('.spectrum-tooltip')?.textContent).toMatch(
        /dBFS okamžitě.*křivka vyhlazená/,
      );
      const second = plotAt(10.4, 350);
      expect(parseFloat(guide.style.top)).toBeGreaterThan(firstY);
      expect((parseFloat(guide.style.left) * 640) / 100).toBeCloseTo(binX);
      expect(first.some((pixel) => Math.abs(pixel - x(440)) < 5)).toBe(true);
      expect(second.some((pixel) => Math.abs(pixel - x(880)) < 5)).toBe(true);

      const scheduled = raf.mock.lastCall?.[0];
      if (ending === 'ručně') await click('Zastavit přehrávání');
      else await act(async () => node.onended?.());
      expect(cancelFrame).toHaveBeenCalledWith(123);
      const frameCount = raf.mock.calls.length;
      scheduled?.(500);
      expect(raf.mock.calls).toHaveLength(frameCount);
      expect(container.querySelector('#spectrum-title')).not.toBeNull();
      await click('Smazat nahrávku');
      expect(container.querySelector('#spectrum-title')).toBeNull();
      expect(container.querySelectorAll('#recorder canvas')).toHaveLength(0);
    },
  );

  it('přesune se na začátek, střed i konec a při pauze nespustí zvuk', async () => {
    const created: Array<typeof node> = [];
    vi.stubGlobal(
      'AudioContext',
      class extends Context {
        createBufferSource() {
          const source = {
            loop: false,
            onended: null,
            connect: vi.fn(),
            disconnect: vi.fn(),
            start: vi.fn(),
            stop: vi.fn(),
          };
          created.push(source);
          return source;
        }
      },
    );
    decode.mockResolvedValueOnce(audioBuffer(3200));
    await click('Spustit nahrávání');
    await click('Zastavit nahrávání');
    const slider = container.querySelector<HTMLInputElement>(
      '#recorder input[type=range]',
    )!;
    expect(slider.max).toBe('0.1');
    async function seek(seconds: number) {
      await act(async () => {
        Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          'value',
        )?.set?.call(slider, String(seconds));
        slider.dispatchEvent(new Event('input', { bubbles: true }));
      });
    }
    await seek(0.05);
    expect(created).toHaveLength(0);
    audioTime = 10;
    await click('Přehrát nahrávku');
    expect(created[0].start).toHaveBeenCalledExactlyOnceWith(10, 0.05);
    const stale = created[0].onended;
    await seek(0);
    expect(created[0].stop).toHaveBeenCalledOnce();
    expect(created[0].disconnect).toHaveBeenCalledOnce();
    expect(created[1].start).toHaveBeenCalledExactlyOnceWith(10, 0);
    expect(created[0].disconnect.mock.invocationCallOrder[0]).toBeLessThan(
      created[1].start.mock.invocationCallOrder[0],
    );
    await act(async () => stale?.());
    expect(status()).toBe('Probíhá přehrávání.');
    audioTime = 10.02;
    await click('Pozastavit');
    expect(slider.valueAsNumber).toBeCloseTo(0.02);
    expect(created[1].stop).toHaveBeenCalledOnce();
    await seek(0.06);
    expect(created).toHaveLength(2);
    await click('Pokračovat');
    expect(created[2].start).toHaveBeenCalledExactlyOnceWith(10.02, 0.06);
    await seek(0.1);
    expect(created).toHaveLength(3);
    expect(created[2].disconnect).toHaveBeenCalledOnce();
    expect(status()).toBe('Nahrávka je připravena.');
    expect(slider.valueAsNumber).toBeCloseTo(0.1);
    await click('Přehrát nahrávku');
    expect(created[3].start).toHaveBeenCalledExactlyOnceWith(10.02, 0);
  });

  it('udrží ovládání před grafy a rezervuje jejich výšku i po změně stavu', async () => {
    const section = container.querySelector<HTMLElement>('#recorder section')!;
    const controls = container.querySelector('.recorder-controls')!;
    const bounds = vi.spyOn(section, 'getBoundingClientRect');
    const start = button('Spustit nahrávání');
    await click('Spustit nahrávání');
    await click('Zastavit nahrávání');
    bounds.mockReturnValue({ height: 900 } as DOMRect);
    resizeCallbacks.get(section)!();
    raf.mock.lastCall?.[0](performance.now());
    expect(section.style.minBlockSize).toBe('900px');
    await click('Přehrát nahrávku');
    const pause = button('Pozastavit');
    await click('Pozastavit');
    expect(button('Pokračovat')).toBe(pause);
    expect(button('Nahrát znovu')).toBe(start);
    expect(
      controls.compareDocumentPosition(container.querySelector('.waveform')!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(section).toBe(
      container.querySelector<HTMLElement>('#recorder section'),
    );
    await click('Smazat nahrávku');
    bounds.mockReturnValue({ height: 300 } as DOMRect);
    resizeCallbacks.get(section)!();
    expect(section.style.minBlockSize).toBe('900px');
  });

  it('zobrazí po klepnutí přibližnou frekvenci kurzoru i skutečný FFT bin', async () => {
    await click('Spustit nahrávání');
    await click('Zastavit nahrávání');
    const canvas =
      container.querySelector<HTMLCanvasElement>('.spectrum canvas')!;
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      left: 10,
      width: 400,
    } as DOMRect);
    const pointer = new MouseEvent('pointerdown', {
      clientX: 210,
      bubbles: true,
    });
    Object.defineProperty(pointer, 'pointerType', { value: 'touch' });
    canvas.dispatchEvent(pointer);
    const tooltip =
      container.querySelector<HTMLOutputElement>('.spectrum-tooltip')!;
    const guide = container.querySelector<HTMLElement>('.spectrum-guide')!;
    expect(guide.hidden).toBe(false);
    const touchLeave = new MouseEvent('pointerleave');
    Object.defineProperty(touchLeave, 'pointerType', { value: 'touch' });
    canvas.dispatchEvent(touchLeave);
    expect(guide.hidden).toBe(false);
    expect(tooltip.hidden).toBe(false);
    expect(tooltip.textContent).toMatch(
      /Kurzor ≈ .* Hz · FFT bin \d+ \(≈ .* Hz\) · .*dBFS/,
    );
  });

  it('kreslí od 20 Hz bez prázdného pásu a spojí basové hodnoty bez překmitu', async () => {
    const rate = 48000;
    const binWidth = rate / 4096;
    const buffer = audioBuffer(16000, rate);
    const signal = Float32Array.from(
      { length: 16000 },
      (_, frame) => 0.5 * Math.sin((2 * Math.PI * 4 * binWidth * frame) / rate),
    );
    for (let channel = 0; channel < 2; channel++)
      buffer.getChannelData(channel).set(signal);
    decode.mockResolvedValueOnce(buffer);
    await click('Spustit nahrávání');
    await click('Zastavit nahrávání');
    const chart =
      container.querySelector<HTMLCanvasElement>('.spectrum canvas')!;
    Object.defineProperties(chart, {
      clientWidth: { value: 640 },
      clientHeight: { value: 100 },
    });
    vi.spyOn(chart, 'getBoundingClientRect').mockReturnValue({
      left: 10,
      top: 20,
      width: 640,
      height: 100,
    } as DOMRect);
    drawing.fillRect.mockClear();
    drawing.bezierCurveTo.mockClear();
    drawing.moveTo.mockClear();
    resizeCallbacks.get(chart)!();
    const x = (bin: number) =>
      (640 * Math.log((bin * binWidth) / 20)) / Math.log(1000);
    expect(drawing.fillRect).not.toHaveBeenCalled();
    expect(drawing.moveTo.mock.lastCall?.[0]).toBe(0);
    const curves = drawing.bezierCurveTo.mock.calls;
    expect(curves.length).toBeGreaterThan(2);
    for (let index = 0; index < curves.length; index++) {
      const [x1, y1, x2, y2, endX, endY] = curves[index];
      expect(x1).toBeGreaterThan(x(index + 2));
      expect(x2).toBeGreaterThan(x1);
      expect(endX).toBeCloseTo(x(index + 3));
      expect(x2).toBeLessThan(endX);
      expect(y2).toBe(endY);
      if (index > 0) expect(y1).toBe(curves[index - 1][5]);
    }

    const tooltip =
      container.querySelector<HTMLOutputElement>('.spectrum-tooltip')!;
    Object.defineProperty(tooltip, 'offsetHeight', { value: 30 });
    chart.dispatchEvent(
      new MouseEvent('pointermove', { clientX: 10 + x(4), clientY: 23 }),
    );
    expect(chart.parentElement?.contains(tooltip)).toBe(true);
    expect(tooltip.textContent).toContain('FFT bin 4 (≈ 50 Hz) · -6 dBFS');
    expect(parseFloat(tooltip.style.left)).toBeGreaterThan(x(4));
    expect(tooltip.style.top).toBe('4px');
    chart.dispatchEvent(
      new MouseEvent('pointermove', { clientX: 649, clientY: 119 }),
    );
    expect(
      parseFloat(tooltip.style.left) + parseFloat(tooltip.style.inlineSize),
    ).toBeLessThan(639);
    expect(tooltip.style.top).toBe('66px');
  });

  it('ukotví sondu na dostupný bin a zobrazí ticho u spodního okraje i po změně velikosti', async () => {
    const silent = audioBuffer(16000, 32000);
    silent.getChannelData(0).fill(0);
    silent.getChannelData(1).fill(0);
    decode.mockResolvedValueOnce(silent);
    await click('Spustit nahrávání');
    await click('Zastavit nahrávání');
    const chart =
      container.querySelector<HTMLCanvasElement>('.spectrum canvas')!;
    const guide = container.querySelector<HTMLElement>('.spectrum-guide')!;
    const tooltip =
      container.querySelector<HTMLOutputElement>('.spectrum-tooltip')!;
    expect(guide.hidden).toBe(true);

    let width = 400;
    let height = 100;
    Object.defineProperties(chart, {
      clientWidth: { get: () => width },
      clientHeight: { get: () => height },
    });
    vi.spyOn(chart, 'getBoundingClientRect').mockImplementation(
      () => ({ left: 10, width }) as DOMRect,
    );
    resizeCallbacks.get(chart)!();

    chart.dispatchEvent(new MouseEvent('pointermove', { clientX: 0 }));
    expect(tooltip.textContent).toContain('Kurzor ≈ 20 Hz · FFT bin 3');
    expect(tooltip.textContent).toContain('−∞ dBFS');
    expect(parseFloat(guide.style.top)).toBeCloseTo(99.5);
    expect(parseFloat(guide.style.left)).toBeGreaterThan(0);

    chart.dispatchEvent(new MouseEvent('pointermove', { clientX: 1000 }));
    expect(tooltip.textContent).toContain('FFT bin 2048');
    expect(parseFloat(guide.style.left)).toBeCloseTo(100);
    width = 200;
    height = 50;
    drawing.moveTo.mockClear();
    resizeCallbacks.get(chart)!();
    expect(drawing.moveTo.mock.lastCall?.[0]).toBe(0);
    expect(parseFloat(guide.style.top)).toBeCloseTo(99);
    expect(parseFloat(guide.style.left)).toBeCloseTo(100);
    chart.dispatchEvent(new MouseEvent('pointerleave'));
    expect(guide.hidden).toBe(true);
    expect(tooltip.hidden).toBe(true);
  });

  it('ořízne kombinovaný přenos až při kreslení a v sondě ponechá jeho skutečnou hodnotu', async () => {
    decode.mockResolvedValueOnce(audioBuffer(4800, 48000));
    await click('Spustit nahrávání');
    await click('Zastavit nahrávání');
    const graph = container.querySelector('.spectrum')!;
    const chart = graph.querySelector('canvas')!;
    const tooltip = graph.querySelector('.spectrum-tooltip')!;
    const notice = graph.querySelector<HTMLParagraphElement>('[role=status]')!;
    const select = graph.querySelector('select')!;
    const setValue = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!;
    Object.defineProperties(chart, {
      clientWidth: { value: 640 },
      clientHeight: { value: 100 },
    });
    vi.spyOn(chart, 'getBoundingClientRect').mockReturnValue({
      left: 10,
      top: 20,
      width: 640,
      height: 100,
    } as DOMRect);
    async function choose(index: number) {
      await act(async () => {
        select.value = String(index);
        select.dispatchEvent(new Event('change', { bubbles: true }));
      });
    }
    function probeAt1000() {
      const event = new MouseEvent('pointermove', { clientY: 23 });
      Object.defineProperty(event, 'clientX', {
        value: 10 + (640 * Math.log(1000 / 20)) / Math.log(1000),
      });
      chart.dispatchEvent(event);
    }
    await choose(2);
    const fields = [
      ...graph.querySelectorAll<HTMLInputElement>(
        '.eq-settings input[type=number]',
      ),
    ];
    const enter = (index: number, value: number) =>
      act(async () => {
        setValue.call(fields[index], String(value));
        fields[index].dispatchEvent(new Event('input', { bubbles: true }));
      });
    for (const [index, value] of [
      [0, 12000],
      [2, 1000],
      [4, 100],
    ])
      await enter(index, value);
    await act(async () =>
      graph
        .querySelector<HTMLInputElement>('.eq-legend li:nth-child(2) input')!
        .click(),
    );
    for (const [gain, expected, edge] of [
      [12, '+36', 0],
      [-48, '-143,9', 97],
      [2, '+6', null],
    ] as const) {
      for (const index of [1, 3, 5]) {
        expect([fields[index].min, fields[index].max]).toEqual(['-48', '12']);
        await enter(index, gain);
      }
      drawing.fillRect.mockClear();
      drawing.lineTo.mockClear();
      resizeCallbacks.get(chart)!();
      probeAt1000();
      expect(tooltip.textContent).toContain(`Účinek ekvalizéru ${expected} dB`);
      expect(tooltip.textContent?.includes('mimo rozsah grafu')).toBe(
        edge !== null,
      );
      expect(notice.hidden).toBe(edge === null);
      expect(
        drawing.fillRect.mock.calls.some(
          ([, y, width, height]) => y === edge && width === 4 && height === 3,
        ),
      ).toBe(edge !== null);
      expect(drawing.lineTo.mock.calls.some(([, y]) => y < 0 || y > 100)).toBe(
        edge !== null,
      );
    }
    await choose(0);
    probeAt1000();
    expect(notice.hidden).toBe(true);
    expect(tooltip.textContent).toMatch(/dBFS.*Účinek ekvalizéru 0 dB$/);
    expect(chart.getAttribute('aria-valuetext')).toContain(
      'Účinek ekvalizéru 0 dB',
    );
    await act(async () =>
      graph
        .querySelector<HTMLInputElement>('.eq-legend li:nth-child(3) input')!
        .click(),
    );
    expect(tooltip.textContent).not.toContain('Účinek ekvalizéru');
    expect(notice.hidden).toBe(true);
  });

  it('označí hodnoty nad 0 dBFS a zpřístupní sondu klávesnicí i čtečce', async () => {
    const buffer = audioBuffer(2, 32000);
    buffer.getChannelData(0).fill(1);
    buffer.getChannelData(1).fill(1);
    decode.mockResolvedValueOnce(buffer);
    await click('Spustit nahrávání');
    await click('Zastavit nahrávání');
    const chart = container.querySelector<HTMLCanvasElement>(
      'canvas[role=slider]',
    )!;
    const tooltip =
      container.querySelector<HTMLOutputElement>('.spectrum-tooltip')!;
    expect(chart.tabIndex).toBe(0);
    expect(chart.getAttribute('aria-label')).toBe('Frekvenční sonda');
    expect(
      container.querySelector('.spectrum figcaption')?.textContent,
    ).toMatch(/amplituda a poloha špičky pouze odhady/);
    Object.defineProperties(chart, {
      clientWidth: { value: 640 },
      clientHeight: { value: 100 },
    });
    drawing.fillRect.mockClear();
    resizeCallbacks.get(chart)!();
    expect(
      drawing.fillRect.mock.calls.some(
        ([, y, width, height]) => y === 0 && width === 1 && height === 4,
      ),
    ).toBe(true);

    chart.focus();
    expect(document.activeElement).toBe(chart);
    expect(chart.getAttribute('aria-valuenow')).toBe('3');
    expect(chart.getAttribute('aria-valuetext')).toMatch(
      /FFT bin 3.*6 dBFS okamžitě.*nad rozsahem grafu/,
    );
    expect(tooltip.hidden).toBe(false);
    expect(tooltip.textContent).toBe(chart.getAttribute('aria-valuetext'));
    function key(name: string) {
      const event = new KeyboardEvent('keydown', {
        key: name,
        cancelable: true,
      });
      chart.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
    }
    key('ArrowRight');
    expect(chart.getAttribute('aria-valuenow')).toBe('4');
    expect(chart.getAttribute('aria-valuetext')).toContain('≈ 31 Hz');
    key('ArrowDown');
    key('ArrowLeft');
    expect(chart.getAttribute('aria-valuenow')).toBe('3');
    key('End');
    expect(chart.getAttribute('aria-valuenow')).toBe('2048');
    key('Home');
    expect(chart.getAttribute('aria-valuenow')).toBe('3');
    chart.blur();
    expect(tooltip.hidden).toBe(true);
  });

  it('zobrazuje verzi 0.9.0 a přepíná přístupné záložky klávesnicí', async () => {
    expect(container.textContent).toContain('Vývojová verze 0.9.0');
    const tabs = [
      ...container.querySelectorAll<HTMLButtonElement>('[role=tab]'),
    ];
    tabs[1].focus();
    await act(async () => {
      tabs[1].dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
      );
    });
    expect(document.activeElement).toBe(tabs[2]);
    expect(tabs.map((tab) => tab.getAttribute('aria-selected'))).toEqual([
      'false',
      'false',
      'true',
      'false',
    ]);
    expect(tabs.map((tab) => tab.tabIndex)).toEqual([-1, -1, 0, -1]);
    expect(container.querySelector('#fourier')?.hasAttribute('hidden')).toBe(
      false,
    );
    await act(async () => {
      tabs[2].dispatchEvent(
        new KeyboardEvent('keydown', { key: 'End', bubbles: true }),
      );
    });
    expect(document.activeElement).toBe(tabs[3]);
    expect(container.querySelector('#equalizer')).toBeNull();
    await click('Fourierův rozklad');
    await click('Přejít na nahrávání');
    expect(document.activeElement).toBe(tabs[1]);
  });

  it('mění délku a polohu výřezu, znovu analyzuje PCM a přepíná grafy složek', async () => {
    const rate = 32000;
    const buffer = audioBuffer(rate, rate);
    const signal = Float32Array.from(
      { length: rate },
      (_, frame) =>
        0.6 *
        Math.cos(
          (2 * Math.PI * (frame < rate / 2 ? 500 : 1000) * frame) / rate,
        ),
    );
    for (let channel = 0; channel < 2; channel++)
      buffer.getChannelData(channel).set(signal);
    decode.mockResolvedValueOnce(buffer);
    await click('Spustit nahrávání');
    await click('Zastavit nahrávání');
    await click('Fourierův rozklad');

    const section = container.querySelector('.fourier-section')!;
    const [duration, , mode] = section.querySelectorAll('select');
    const timeline =
      section.querySelector<HTMLDivElement>('.analysis-timeline')!;
    const rectangle =
      section.querySelector<HTMLDivElement>('.analysis-window')!;
    expect(section.querySelector('input[type=range]')).toBeNull();
    vi.spyOn(timeline, 'getBoundingClientRect').mockReturnValue({
      left: 20,
      width: 100,
    } as DOMRect);
    timeline.setPointerCapture = vi.fn();
    const choose = async (control: HTMLSelectElement, value: string) => {
      await act(async () => {
        control.value = value;
        control.dispatchEvent(new Event('change', { bubbles: true }));
      });
    };
    const pointer = async (type: string, clientX: number) => {
      await act(async () => {
        const event = new MouseEvent(type, {
          bubbles: true,
          clientX,
          button: 0,
        });
        Object.defineProperty(event, 'pointerId', { value: 1 });
        timeline.dispatchEvent(event);
      });
    };

    expect(rectangle.style.width).toBe('5%');
    expect(section.textContent).toMatch(/50 ms · 1.?600 vzorků/);
    await choose(duration, '10');
    expect(rectangle.style.width).toBe('1%');
    expect(section.textContent).toMatch(/10 ms · 320 vzorků/);
    await choose(duration, '100');
    expect(rectangle.style.width).toBe('10%');
    expect(section.textContent).toMatch(/100 ms · 3.?200 vzorků/);
    expect(section.querySelector('.wave-legend')?.textContent).toMatch(
      /500 Hz/,
    );

    await pointer('pointerdown', 95);
    expect(rectangle.style.left).toBe('70%');
    expect(rectangle.getAttribute('aria-valuetext')).toBe('0,7 s');
    expect(section.querySelector('.wave-legend')?.textContent).toMatch(
      /1.?000 Hz/,
    );
    await pointer('lostpointercapture', 95);
    await pointer('pointerdown', 92);
    await pointer('pointermove', 150);
    expect(rectangle.style.left).toBe('90%');
    expect(rectangle.style.width).toBe('10%');
    await pointer('lostpointercapture', 150);
    await pointer('pointermove', 30);
    expect(rectangle.style.left).toBe('90%');
    expect(node.start).not.toHaveBeenCalled();

    expect(
      section.querySelector('canvas[aria-label="Překryv sinusových složek"]'),
    ).not.toBeNull();
    await choose(mode, 'stacked');
    expect(
      section.querySelector('canvas[aria-label="Překryv sinusových složek"]'),
    ).toBeNull();
    expect(
      section.querySelector('.wave-legend--stacked li canvas'),
    ).not.toBeNull();
    const checkbox = section.querySelector<HTMLInputElement>(
      '.wave-legend input[type=checkbox]',
    )!;
    const sum = section.querySelector<HTMLCanvasElement>(
      'canvas[aria-label="Součet složek · aproximace"]',
    )!;
    Object.defineProperties(sum, {
      clientWidth: { value: 32 },
      clientHeight: { value: 100 },
    });
    drawing.lineTo.mockClear();
    resizeCallbacks.get(sum)?.();
    expect(
      drawing.lineTo.mock.calls.some(([, y]) => Math.abs(y - 50) > 10),
    ).toBe(true);
    drawing.lineTo.mockClear();
    await act(async () => checkbox.click());
    expect(checkbox.checked).toBe(false);
    drawing.lineTo.mockClear();
    resizeCallbacks.get(sum)?.();
    expect(drawing.lineTo.mock.calls.length).toBeGreaterThan(1);
    expect(drawing.lineTo.mock.calls.every(([, y]) => y === 50)).toBe(true);
    await act(async () => checkbox.click());
    expect(checkbox.checked).toBe(true);
  });

  it.each([10, 50, 100])(
    'přizpůsobí měřítko složkám v úseku %i ms a zachová poměry',
    async (durationMs) => {
      const rate = 32000;
      const buffer = audioBuffer(3200, rate);
      const signal = Float32Array.from(
        { length: 3200 },
        (_, frame) =>
          0.6 * Math.cos((2 * Math.PI * 500 * frame) / rate) +
          0.15 * Math.cos((2 * Math.PI * 1500 * frame) / rate),
      );
      for (let channel = 0; channel < 2; channel++)
        buffer.getChannelData(channel).set(signal);
      decode.mockResolvedValueOnce(buffer);
      await click('Spustit nahrávání');
      await click('Zastavit nahrávání');
      await click('Fourierův rozklad');

      const section = container.querySelector('.fourier-section')!;
      const [duration, , mode] = section.querySelectorAll('select');
      await act(async () => {
        duration.value = String(durationMs);
        duration.dispatchEvent(new Event('change', { bubbles: true }));
      });

      function excursions(canvas: HTMLCanvasElement) {
        Object.defineProperties(canvas, {
          clientWidth: { value: 320 },
          clientHeight: { value: 100 },
        });
        drawing.stroke.mockClear();
        drawing.moveTo.mockClear();
        drawing.lineTo.mockClear();
        resizeCallbacks.get(canvas)?.();
        const strokeOrder = drawing.stroke.mock.invocationCallOrder;
        const points = [drawing.moveTo, drawing.lineTo].flatMap((method) =>
          method.mock.calls.map(([, y], i) => ({
            y,
            order: method.mock.invocationCallOrder[i],
          })),
        );
        return strokeOrder
          .slice(1)
          .map((end, i) =>
            Math.max(
              ...points
                .filter(({ order }) => order > strokeOrder[i] && order < end)
                .map(
                  ({ y }) => Math.abs(y - canvas.height / 2) / canvas.height,
                ),
            ),
          );
      }

      const overlay = section.querySelector<HTMLCanvasElement>(
        'canvas[aria-label="Překryv sinusových složek"]',
      )!;
      const [strong, weak] = excursions(overlay);
      expect(strong).toBeCloseTo(0.45, 4);
      expect(strong / weak).toBeCloseTo(4, 3);

      const original = section.querySelector<HTMLCanvasElement>(
        'canvas[aria-label="Původní úsek nahrávky"]',
      )!;
      const sum = section.querySelector<HTMLCanvasElement>(
        'canvas[aria-label="Součet složek · aproximace"]',
      )!;
      const [originalPeak] = excursions(original);
      const [sumPeak] = excursions(sum);
      expect(sumPeak / originalPeak).toBeCloseTo(
        (rate * durationMs) / 1000 / (2 * 4096),
        4,
      );

      await act(async () => {
        mode.value = 'stacked';
        mode.dispatchEvent(new Event('change', { bubbles: true }));
      });
      const miniPlots = section.querySelectorAll<HTMLCanvasElement>(
        '.wave-legend--stacked canvas',
      );
      expect(miniPlots).toHaveLength(2);
      const expectedPeaks = [0.6, 0.15];
      [...miniPlots].forEach((canvas, index) => {
        const description = document.getElementById(
          canvas.getAttribute('aria-describedby')!,
        );
        expect(description?.textContent).toContain(
          'individuální automatické měřítko Y',
        );
        const limits = description?.textContent?.match(
          /rozsah −([\d,]+) až \+([\d,]+)/,
        );
        expect(limits?.[1]).toBe(limits?.[2]);
        const maximum = Number(limits?.[2]?.replace(',', '.'));
        expect(maximum).toBeCloseTo(
          (expectedPeaks[index] * rate * durationMs) / 1000 / (2 * 4096 * 0.9),
          4,
        );
        const [peak] = excursions(canvas);
        expect(peak).toBeCloseTo(0.45, 4);
      });
    },
  );

  it('vysvětlí amplitudu FFT binu a neoznačí slabý tón nulou', async () => {
    const rate = 32000;
    const buffer = audioBuffer(3200, rate);
    const signal = Float32Array.from(
      { length: 3200 },
      (_, frame) => 0.028 * Math.cos((2 * Math.PI * 500 * frame) / rate),
    );
    for (let channel = 0; channel < 2; channel++)
      buffer.getChannelData(channel).set(signal);
    decode.mockResolvedValueOnce(buffer);
    await click('Spustit nahrávání');
    await click('Zastavit nahrávání');
    await click('Fourierův rozklad');

    const section = container.querySelector('.fourier-section')!;
    const duration = section.querySelector('select')!;
    await act(async () => {
      duration.value = '10';
      duration.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const legend = section.querySelector('.wave-legend')!;
    expect(legend.textContent).toContain('500 Hz · amplituda < 0,01 · fáze');
    const explanation = Array.from(section.querySelectorAll('p')).find((p) =>
      p.textContent?.includes('amplitudu příspěvku vybraného FFT binu'),
    );
    expect(explanation?.textContent).toContain(
      'Délka úseku, Hannovo okno a doplnění nul',
    );
    expect(explanation?.textContent).toMatch(
      /při 10, 50 a 100 ms různou zobrazenou amplitudu/,
    );

    await act(async () => {
      duration.value = '100';
      duration.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(legend.textContent).toContain('500 Hz · amplituda 0,01 · fáze');
  });

  it('přehraje pouze výřez a aproximaci ze stejných koeficientů jako graf', async () => {
    const rate = 32000;
    const frameCount = 1600;
    const buffer = audioBuffer(2 * frameCount, rate);
    const signal = Float32Array.from({ length: 2 * frameCount }, (_, frame) => {
      const amplitude = frame < frameCount ? 0.1 : 0.5;
      return (
        amplitude * Math.cos((2 * Math.PI * 500 * frame) / rate) +
        0.25 * Math.cos((2 * Math.PI * 1000 * frame) / rate)
      );
    });
    for (let channel = 0; channel < 2; channel++)
      buffer.getChannelData(channel).set(signal);
    decode.mockResolvedValueOnce(buffer);
    await click('Spustit nahrávání');
    await click('Zastavit nahrávání');
    await click('Fourierův rozklad');
    close.mockClear();
    const rectangle = container.querySelector<HTMLElement>('.analysis-window')!;
    const original = container.querySelector(
      '[aria-label="Poslech původního úseku"]',
    )!;
    const sum = container.querySelector('[aria-label="Poslech aproximace"]')!;
    const originalButton = original.querySelector('button')!;
    const sumButton = sum.querySelector('button')!;
    const originalLoop = original.querySelector<HTMLInputElement>('input')!;
    const sumLoop = sum.querySelector<HTMLInputElement>('input')!;
    const played = () =>
      (node as typeof node & { buffer: AudioBuffer }).buffer.getChannelData(0);

    async function key(value: string) {
      await act(async () => {
        const event = new KeyboardEvent('keydown', {
          key: value,
          bubbles: true,
          cancelable: true,
        });
        rectangle.dispatchEvent(event);
        expect(event.defaultPrevented).toBe(true);
      });
    }

    rectangle.focus();
    expect(document.activeElement).toBe(rectangle);
    await key('ArrowRight');
    expect(rectangle.getAttribute('aria-valuetext')).toBe('0,001 s');
    await key('End');
    expect(rectangle.getAttribute('aria-valuetext')).toBe('0,05 s');
    expect(rectangle.style.left).toBe('50%');

    await act(async () => originalLoop.click());
    await act(async () => originalButton.click());
    expect(node.loop).toBe(true);
    expect(makeBuffer).toHaveBeenLastCalledWith(frameCount, rate);
    expect(played().slice(16, -16)).toEqual(signal.slice(frameCount + 16, -16));
    expect(played()[0]).toBe(0);
    expect(Object.is(Math.abs(played()[frameCount - 1]), 0)).toBe(true);
    expect(buffer.getChannelData(0)).toEqual(signal);

    await act(async () => sumLoop.click());
    await act(async () => sumButton.click());
    expect(node.stop).toHaveBeenCalledOnce();
    expect(node.stop.mock.invocationCallOrder[0]).toBeLessThan(
      node.start.mock.invocationCallOrder[1],
    );
    expect(originalButton.textContent).toBe('Přehrát');
    expect(sumButton.textContent).toBe('Zastavit');
    expect(node.loop).toBe(true);
    expect(makeBuffer).toHaveBeenLastCalledWith(frameCount, rate);
    const inverseGain = frameCount / (2 * 4096);
    for (const index of [32, 63, 101, 700]) {
      expect(played()[index]).toBeCloseTo(
        signal[frameCount + index] * inverseGain,
        6,
      );
    }

    await act(async () => sumLoop.click());
    expect(node.loop).toBe(false);
    expect(node.start).toHaveBeenCalledTimes(2);
    const components = [
      ...container.querySelectorAll<HTMLInputElement>('.wave-legend input'),
    ];
    expect(components).toHaveLength(2);
    await act(async () => components[0].click());
    expect(node.stop).toHaveBeenCalledTimes(2);
    await act(async () => sumButton.click());
    expect(played()[32]).toBeCloseTo(0.25 * inverseGain, 6);
    await act(async () => components[1].click());
    expect(sumButton.textContent).toBe('Přehrát');
    await act(async () => sumButton.click());
    expect(played().every((value) => value === 0)).toBe(true);

    await key('Home');
    expect(rectangle.style.left).toBe('0%');
    expect(sumButton.textContent).toBe('Přehrát');
    expect(node.stop).toHaveBeenCalledTimes(4);
    await act(async () => originalButton.click());
    await act(async () => originalButton.click());
    expect(node.stop).toHaveBeenCalledTimes(5);
    expect(node.disconnect).toHaveBeenCalledTimes(5);
    expect(close).toHaveBeenCalledTimes(5);

    await act(async () => originalButton.click());
    const duration = container.querySelector<HTMLSelectElement>(
      '.fourier-section select',
    )!;
    await act(async () => {
      duration.value = '10';
      duration.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(originalButton.textContent).toBe('Přehrát');
    expect(node.stop).toHaveBeenCalledTimes(6);
    await act(async () => originalButton.click());
    expect(makeBuffer).toHaveBeenLastCalledWith(320, rate);
    await click('Nahrávání a spektrum');
    await click('Smazat nahrávku');
    expect(node.stop).toHaveBeenCalledTimes(7);
    expect(node.disconnect).toHaveBeenCalledTimes(7);
    expect(close).toHaveBeenCalledTimes(7);
  });

  it('zruší rozběh poslechu při změně výřezu a uvolní kontext i při přirozeném konci', async () => {
    await click('Spustit nahrávání');
    await click('Zastavit nahrávání');
    await click('Fourierův rozklad');
    let ready!: () => void;
    resume.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          ready = resolve;
        }),
    );
    close.mockClear();
    const originalButton = container.querySelector<HTMLButtonElement>(
      '[aria-label="Poslech původního úseku"] button',
    )!;
    await act(async () => originalButton.click());
    const rectangle = container.querySelector('.analysis-window')!;
    await act(async () => {
      rectangle.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'End', bubbles: true }),
      );
    });
    await act(async () => ready());
    expect(node.start).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalledOnce();
    await act(async () => originalButton.click());
    expect(node.start).toHaveBeenCalledOnce();
    await act(async () => node.onended?.());
    expect(originalButton.textContent).toBe('Přehrát');
    expect(node.disconnect).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledTimes(2);
    await click('Nahrávání a spektrum');
    await click('Přehrát nahrávku');
    await click('Fourierův rozklad');
    await act(async () => originalButton.click());
    expect(status()).toBe('Přehrávání je pozastavené.');
    expect(node.stop).toHaveBeenCalledOnce();
    await click('Nahrávání a spektrum');
    await click('Pokračovat');
    expect(originalButton.textContent).toBe('Přehrát');
    expect(node.stop).toHaveBeenCalledTimes(2);
    await click('Fourierův rozklad');
    await act(async () => originalButton.click());
    await act(async () => root?.unmount());
    root = undefined;
    expect(node.stop).toHaveBeenCalledTimes(4);
    expect(node.disconnect).toHaveBeenCalledTimes(5);
    expect(close).toHaveBeenCalledTimes(6);
  });

  it('synchronizuje frekvenci s posuvníkem a zachová poslední platnou hodnotu', async () => {
    await click('Skládání vln');
    const field = container.querySelector<HTMLInputElement>(
      '.sine-controls input[type=number]',
    )!;
    const range = container.querySelector<HTMLInputElement>(
      'input[aria-label="Posuvník frekvence"]',
    )!;
    const setInputValue = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!;
    async function enter(input: HTMLInputElement, value: string) {
      await act(async () => {
        setInputValue.call(input, value);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
    }
    expect(field.labels?.[0].textContent).toContain('Frekvence (Hz)');
    expect(field.min).toBe('20');
    expect(field.max).toBe('2000');
    expect(range.getAttribute('aria-valuetext')).toBe('220 Hz');
    await enter(field, '440');
    expect(range.value).toBe('440');
    await enter(range, '700');
    expect(field.value).toBe('700');

    for (const value of ['-440', '19', '2001', '400,5', '400.5', '']) {
      await enter(field, value);
      expect(range.value).toBe('700');
      expect(field.getAttribute('aria-invalid')).toBe('true');
      await act(async () =>
        field.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
        ),
      );
      expect(field.value).toBe('700');
      expect(field.getAttribute('aria-invalid')).toBe('false');
    }
    for (const bound of ['20', '2000']) {
      await enter(field, bound);
      expect(range.value).toBe(bound);
      expect(range.getAttribute('aria-valuetext')).toBe(`${bound} Hz`);
    }
    field.focus();
    await enter(field, '24001');
    await act(async () => range.focus());
    expect(document.activeElement).toBe(range);
    expect(field.value).toBe('2000');
    expect(field.getAttribute('aria-invalid')).toBe('false');
  });

  it('kreslí součet výrazně nad aktivními složkami a dovolí samostatné grafy', async () => {
    await click('Skládání vln');
    const synth = container.querySelector('#synthesis')!;
    const graph = synth.querySelector<HTMLCanvasElement>(
      'canvas[aria-label="Výsledný součet"]',
    )!;
    const select = synth.querySelector<HTMLSelectElement>(
      '.synthesis-result select',
    )!;
    const fields = synth.querySelector('.sine-controls')!;
    expect(
      graph.compareDocumentPosition(button('Přehrát syntézu')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      button('Přehrát syntézu').compareDocumentPosition(fields) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    Object.defineProperties(graph, {
      clientWidth: { value: 128 },
      clientHeight: { value: 100 },
    });
    const widths: number[] = [];
    drawing.stroke.mockImplementation(() =>
      widths.push((drawing as unknown as CanvasRenderingContext2D).lineWidth),
    );
    function plottedWidths() {
      widths.length = 0;
      resizeCallbacks.get(graph)?.();
      return widths.map((width) => width / widths[0]);
    }

    expect(plottedWidths()).toEqual([1, 3]);
    await act(async () => {
      select.value = 'overlay';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(plottedWidths()).toEqual([1, 1, 1, 3]);
    const legend = synth.querySelector(
      '[aria-label="Legenda hlavního grafu"]',
    )!;
    expect(legend.textContent).toMatch(/Výsledný součet.*220 Hz.*440 Hz/);
    await act(async () =>
      fields.querySelector<HTMLInputElement>('input[type=checkbox]')?.click(),
    );
    expect(plottedWidths()).toEqual([1, 1, 3]);
    expect(legend.textContent).not.toContain('220 Hz');
    const separate = synth.querySelector<HTMLInputElement>(
      'input[type=checkbox]:not(.sine-controls input)',
    )!;
    await act(async () => separate.click());
    expect(synth.querySelectorAll('.waveform--compact')).toHaveLength(1);
    expect(
      fields.compareDocumentPosition(separate) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    drawing.stroke.mockReset();
  });

  it('načte výukovou předvolbu, zobrazí obálku a po úpravě zastaví přehrávač', async () => {
    await click('Skládání vln');
    const synth = container.querySelector('#synthesis')!;
    const preset = synth.querySelector('select')!;
    const choose = (id: string) =>
      act(async () => {
        preset.value = id;
        preset.dispatchEvent(new Event('change', { bubbles: true }));
      });
    expect(preset.labels?.[0].textContent).toContain('Výuková předvolba');
    expect(preset.disabled).toBe(false);
    await choose('beats');
    expect(synth.querySelector('h3')?.textContent).toBe('Rázy');
    expect(synth.textContent).toContain('4 za sekundu');
    expect(synth.querySelector('canvas')?.getAttribute('aria-label')).toBe(
      'Obálka výsledného součtu',
    );
    expect(synth.querySelector('.waveform-axis')?.textContent).toMatch(
      /1\s?000 ms/,
    );
    expect(node.start).not.toHaveBeenCalled();
    await click('Přehrát syntézu');
    expect(node.start).toHaveBeenCalledOnce();
    const [first, second] =
      synth.querySelectorAll<HTMLInputElement>('input[type=number]');
    expect([first.value, second.value]).toEqual(['440', '444']);
    const setValue = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!;
    await act(async () => {
      setValue.call(second, '442');
      second.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(synth.textContent).toContain('2 za sekundu');
    expect(synth.querySelector('.wave-experiment')).toBeNull();
    expect(preset.selectedOptions[0].textContent).toBe('Vlastní nastavení');
    expect(node.stop).toHaveBeenCalledOnce();
    await choose('square-wave-approximation');
    expect(synth.querySelectorAll('fieldset')).toHaveLength(5);
    expect(synth.querySelector('canvas')?.getAttribute('aria-label')).toBe(
      'Výsledný součet',
    );
    expect(node.start).toHaveBeenCalledOnce();
    const help = synth.querySelector('details')!;
    const summary = help.querySelector('summary')!;
    expect(help.open).toBe(false);
    await act(async () => summary.click());
    expect(help.open).toBe(true);
    await act(async () => summary.click());
    expect(help.open).toBe(false);
  });

  it('kreslí husté kmity jako samostatná minima a maxima při různé šířce', async () => {
    await click('Skládání vln');
    const synth = container.querySelector('#synthesis')!;
    const preset = synth.querySelector('select')!;
    await act(async () => {
      preset.value = 'beats';
      preset.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const mainMode = synth.querySelector<HTMLSelectElement>(
      '.synthesis-result select',
    )!;
    await act(async () => {
      mainMode.value = 'overlay';
      mainMode.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const canvas = synth.querySelector('canvas')!;
    let width = 320;
    Object.defineProperties(canvas, {
      clientWidth: { get: () => width },
      clientHeight: { value: 100 },
    });
    for (width of [320, 900]) {
      drawing.moveTo.mockClear();
      drawing.lineTo.mockClear();
      resizeCallbacks.get(canvas)!();
      // One baseline, two dense input traces, two continuous envelope bounds.
      const extrema = drawing.moveTo.mock.calls.slice(1, 1 + width * 2);
      const ends = drawing.lineTo.mock.calls.slice(1, 1 + width * 2);
      expect(extrema).toHaveLength(width * 2);
      expect(extrema.map(([x]) => x)).toEqual(ends.map(([x]) => x));
      expect(extrema.some(([, y], i) => y - ends[i][1] > 4)).toBe(true);
      expect(synth.textContent).toContain('nejvyšší hodnotu');
    }
  });

  it('při přepínání zachová nahrávku a nastavení syntézy a zastaví skrytý zdroj', async () => {
    await click('Spustit nahrávání');
    await click('Zastavit nahrávání');
    await click('Skládání vln');
    const synth = container.querySelector('#synthesis')!;
    const graph = synth.querySelector<HTMLCanvasElement>(
      'canvas[aria-label="Výsledný součet"]',
    )!;
    const fieldsets = () => synth.querySelectorAll('fieldset');
    expect(fieldsets()).toHaveLength(2);
    const frequencies = () =>
      [...synth.querySelectorAll<HTMLInputElement>('input[type=number]')].map(
        (input) => input.valueAsNumber,
      );
    expect(frequencies()).toEqual([220, 440]);
    Object.defineProperties(graph, {
      clientWidth: { value: 64 },
      clientHeight: { value: 100 },
    });
    drawing.lineTo.mockClear();
    resizeCallbacks.get(graph)?.();
    const before = drawing.lineTo.mock.calls.slice();

    await click('Přehrát syntézu');
    expect(makeBuffer).toHaveBeenLastCalledWith(120000, 48000);
    const played = (
      node as typeof node & { buffer: AudioBuffer }
    ).buffer.getChannelData(0);
    expect(played[1200]).toBeCloseTo(
      0.35 * Math.sin(2 * Math.PI * 220 * 0.025) +
        0.25 * Math.sin(2 * Math.PI * 440 * 0.025),
    );
    await act(async () => fieldsets()[0].querySelector('input')?.click());
    expect(node.stop).toHaveBeenCalledOnce();
    expect(node.disconnect).toHaveBeenCalledOnce();
    drawing.lineTo.mockClear();
    resizeCallbacks.get(graph)?.();
    expect(drawing.lineTo.mock.calls).not.toEqual(before);

    await click('Přidat složku');
    expect(fieldsets()).toHaveLength(3);
    await act(async () => fieldsets()[0].querySelector('button')?.click());
    await act(async () => fieldsets()[1].querySelector('button')?.click());
    expect(fieldsets()).toHaveLength(1);
    expect(fieldsets()[0].querySelector('button')?.disabled).toBe(true);
    await click('Přehrát syntézu');
    await click('Fourierův rozklad');
    expect(node.stop).toHaveBeenCalledTimes(2);
    expect(container.querySelector('#decomposition-title')).not.toBeNull();
    await click('Skládání vln');
    expect(fieldsets()).toHaveLength(1);
    expect(frequencies()).toEqual([440]);
    await click('Nahrávání a spektrum');
    expect(container.querySelector('#spectrum-title')).not.toBeNull();
  });

  async function reload() {
    await act(async () => root?.unmount());
    root = createRoot(container);
    await render();
    await click('Nahrávání a spektrum');
  }

  it('obnoví nahrávku, nahradí ji a po smazání ji znovu nenačte', async () => {
    await click('Spustit nahrávání');
    await click('Zastavit nahrávání');
    expect(stored?.frameCount).toBe(16001);
    await reload();
    expect(status()).toBe('Nahrávka je připravena.');
    expect(container.querySelector('#spectrum-title')).not.toBeNull();
    decode.mockResolvedValueOnce(audioBuffer(3200));
    getUserMedia.mockResolvedValueOnce({ getTracks: () => [new Track()] });
    await click('Nahrát znovu');
    await click('Zastavit nahrávání');
    expect(stored?.frameCount).toBe(3200);
    await reload();
    await click('Přehrát nahrávku');
    expect(makeBuffer).toHaveBeenLastCalledWith(3200, 32000);
    await click('Smazat nahrávku');
    expect(storage.remove).toHaveBeenCalledOnce();
    expect(node.stop).toHaveBeenCalledOnce();
    expect(container.querySelector('#decomposition-title')).toBeNull();
    await reload();
    expect(container.querySelector('#spectrum-title')).toBeNull();
  });

  it('upravuje ekvalizér za běhu v jediném spektru bez restartu přehrávání', async () => {
    const param = () => ({
      value: 0,
      cancelScheduledValues: vi.fn(),
      cancelAndHoldAtTime: vi.fn(),
      setValueAtTime: vi.fn(),
      setTargetAtTime: vi.fn(),
    });
    const disconnectGraph = vi.fn();
    const graphNode = () => ({ connect: vi.fn(), disconnect: disconnectGraph });
    const params = Array.from({ length: 3 }, param);
    const bandGains = Array.from({ length: 3 }, param);
    const gains: ReturnType<typeof param>[] = [];
    let band = 0;
    vi.stubGlobal(
      'AudioContext',
      class extends Context {
        sampleRate?: number;
        constructor(options?: AudioContextOptions) {
          super();
          this.sampleRate = options?.sampleRate;
        }
        createAnalyser() {
          return { ...analyser, ...graphNode() };
        }
        createBiquadFilter() {
          return {
            ...graphNode(),
            frequency: params[band],
            gain: bandGains[band++],
            Q: param(),
          };
        }
        createGain() {
          const gain = param();
          gains.push(gain);
          return { ...graphNode(), gain };
        }
        createWaveShaper() {
          return graphNode();
        }
      },
    );
    await click('Spustit nahrávání');
    await click('Zastavit nahrávání');
    const before = stored?.channels[0].slice();
    const graph = container.querySelector('.spectrum')!;
    const select = graph.querySelector('select')!;
    async function choose(index: number) {
      await act(async () => {
        select.value = String(index);
        select.dispatchEvent(new Event('change', { bubbles: true }));
      });
    }
    await choose(1);
    expect(graph.querySelectorAll('canvas')).toHaveLength(1);
    expect(graph.textContent).toContain('Spektrum (dBFS)');
    expect(graph.textContent).toContain('Účinek EQ (dB)');
    expect(graph.querySelector('[aria-label="Výšky v Hz"]')).toHaveProperty(
      'value',
      '600',
    );
    await choose(2);
    expect(
      [...graph.querySelectorAll('.eq-point')].map((point) =>
        point.getAttribute('aria-pressed'),
      ),
    ).toEqual(['true', 'true', 'true']);
    expect(graph.querySelector('[aria-label="Basy v Hz"]')).toHaveProperty(
      'value',
      '450',
    );
    await click('Přehrát nahrávku');

    const point = graph.querySelector<HTMLButtonElement>('.eq-point')!;
    await act(async () =>
      point.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
      ),
    );
    await act(async () =>
      point.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }),
      ),
    );
    expect(bandGains[0].setTargetAtTime).toHaveBeenLastCalledWith(
      -35,
      0,
      0.008,
    );
    const treble = graph.querySelector<HTMLInputElement>(
      '[aria-label="Výšky zesílení v dB"]',
    )!;
    const setValue = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!;
    await act(async () => {
      setValue.call(treble, '8');
      treble.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(bandGains[2].setTargetAtTime).toHaveBeenLastCalledWith(8, 0, 0.008);
    expect(
      graph.querySelectorAll('.eq-point')[2].getAttribute('aria-label'),
    ).toContain('8 dB');
    const midPoint = graph.querySelectorAll<HTMLButtonElement>('.eq-point')[1];
    const midGain = graph.querySelector<HTMLInputElement>(
      '[aria-label="Středy zesílení v dB"]',
    )!;
    async function enterMidGain(value: string) {
      await act(async () => {
        midGain.focus();
        setValue.call(midGain, value);
        midGain.dispatchEvent(new Event('input', { bubbles: true }));
      });
    }
    const key = (name: string) =>
      new KeyboardEvent('keydown', { key: name, bubbles: true });
    expect(midGain.min).toBe('-48');
    expect(midGain.max).toBe('12');
    await enterMidGain('-47');
    expect(bandGains[1].setTargetAtTime).toHaveBeenLastCalledWith(
      -47,
      0,
      0.008,
    );
    await act(async () => {
      midGain.blur();
      midPoint.dispatchEvent(key('ArrowDown'));
    });
    expect(midGain.valueAsNumber).toBe(-48);
    expect(midPoint.style.top).toBe('100%');
    expect(bandGains[1].setTargetAtTime).toHaveBeenLastCalledWith(
      -48,
      0,
      0.008,
    );
    await act(async () => midPoint.dispatchEvent(key('ArrowUp')));
    await enterMidGain('-70');
    expect(midGain.validity.rangeUnderflow).toBe(true);
    expect(bandGains[1].setTargetAtTime).toHaveBeenLastCalledWith(
      -47,
      0,
      0.008,
    );
    await act(async () => midGain.dispatchEvent(key('Enter')));
    expect(midGain.valueAsNumber).toBe(-48);
    expect(bandGains[1].setTargetAtTime).toHaveBeenLastCalledWith(
      -48,
      0,
      0.008,
    );
    expect(params[0].setTargetAtTime).toHaveBeenLastCalledWith(459, 0, 0.008);
    expect(select.selectedOptions[0].textContent).toBe('Vlastní');
    expect(graph.querySelector('[aria-label="Basy v Hz"]')).toHaveProperty(
      'value',
      '459',
    );

    await act(async () =>
      graph
        .querySelector<HTMLInputElement>('.analysis-controls input')
        ?.click(),
    );
    expect(gains[0].setTargetAtTime).toHaveBeenLastCalledWith(1, 0, 0.008);
    expect(graph.querySelectorAll('.eq-point')).toHaveLength(0);
    expect(node.start).toHaveBeenCalledOnce();
    expect(node.stop).not.toHaveBeenCalled();
    await act(async () =>
      graph
        .querySelector<HTMLInputElement>('.analysis-controls input')
        ?.click(),
    );
    expect(graph.querySelector('[aria-label="Basy v Hz"]')).toHaveProperty(
      'value',
      '459',
    );
    await choose(3);
    expect(params[1].setTargetAtTime).toHaveBeenLastCalledWith(1500, 0, 0.008);
    expect(bandGains[1].setTargetAtTime).toHaveBeenLastCalledWith(0, 0, 0.008);
    expect(gains[0].setTargetAtTime).toHaveBeenLastCalledWith(0, 0, 0.008);
    await click('Obnovit původní zvuk');
    expect(select.selectedOptions[0].textContent).toBe('Původní zvuk');
    expect(gains[0].setTargetAtTime).toHaveBeenLastCalledWith(1, 0, 0.008);
    expect(
      [...graph.querySelectorAll('.eq-point')].every(
        (point) => point.getAttribute('aria-pressed') === 'false',
      ),
    ).toBe(true);
    expect(node.start).toHaveBeenCalledOnce();
    const closed = close.mock.calls.length;
    expect(stored?.channels[0]).toEqual(before);
    expect(storage.save).toHaveBeenCalledOnce();
    const disconnected = disconnectGraph.mock.calls.length;
    await click('Smazat nahrávku');
    expect(node.stop).toHaveBeenCalledOnce();
    expect(disconnectGraph).toHaveBeenCalledTimes(disconnected + 18);
    expect(close).toHaveBeenCalledTimes(closed + 1);
    expect(container.querySelector('.spectrum')).toBeNull();
  });

  it('nabídne výběr nad grafem a sladí předvolbu s body, poli a oběma křivkami', async () => {
    const rate = 32768;
    const buffer = audioBuffer(8192, rate);
    const signal = Float32Array.from({ length: 8192 }, (_, frame) =>
      [128, 440, 1400, 6400].reduce(
        (sum, hz) => sum + 0.1 * Math.sin((2 * Math.PI * hz * frame) / rate),
        0,
      ),
    );
    for (let channel = 0; channel < 2; channel++)
      buffer.getChannelData(channel).set(signal);
    decode.mockResolvedValueOnce(buffer);
    await click('Spustit nahrávání');
    await click('Zastavit nahrávání');
    const chart = container.querySelector('.spectrum')!;
    const select = chart.querySelector('select')!;
    const canvas = chart.querySelector('canvas')!;
    Object.defineProperties(canvas, {
      clientWidth: { value: 640 },
      clientHeight: { value: 160 },
    });
    expect(
      select.compareDocumentPosition(canvas) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect([...select.options].map((option) => option.textContent)).toEqual([
      'Původní zvuk',
      'Pod vodou',
      'Vysílačka',
      'Telefon',
      'Vlastní',
    ]);
    const strokes = new Map<string, number[][]>();
    let pathStart = 0;
    drawing.beginPath.mockImplementation(() => {
      pathStart = drawing.lineTo.mock.calls.length;
    });
    drawing.stroke.mockImplementation(() => {
      const color = (drawing as unknown as CanvasRenderingContext2D)
        .strokeStyle as string;
      strokes.set(color, drawing.lineTo.mock.calls.slice(pathStart));
    });
    const drawPreset = async (value: string) => {
      drawing.lineTo.mockClear();
      strokes.clear();
      await act(async () => {
        select.value = value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      });
      raf.mock.lastCall?.[0](performance.now());
      const points = [...chart.querySelectorAll('.eq-point')];
      const fields = [
        ...chart.querySelectorAll<HTMLInputElement>(
          '.eq-settings input[type=number]',
        ),
      ];
      return {
        labels: points.map((point) => point.getAttribute('aria-label')),
        activated: points.map((point) => point.getAttribute('aria-pressed')),
        fields: fields.map((field) => field.valueAsNumber),
        filtered:
          chart.querySelectorAll<HTMLInputElement>('.eq-legend input')[1]
            .checked,
        filteredCurve: strokes.get('#ffad9d'),
        responseCurve: strokes.get('#c9b5ed'),
      };
    };
    const underwater = await drawPreset('1');
    expect(underwater.fields).toEqual([250, 3, 1000, -6, 600, -36]);
    expect(underwater.labels).toEqual([
      'Basy, 250 Hz, 3 dB',
      'Středy, 1000 Hz, -6 dB',
      'Výšky, 600 Hz, -36 dB',
    ]);
    expect(underwater.activated).toEqual(['true', 'true', 'true']);
    expect(underwater.filtered).toBe(true);
    const radio = await drawPreset('2');
    expect(radio.fields).toEqual([450, -36, 1400, 10, 3000, -36]);
    expect(underwater.filteredCurve?.length).toBeGreaterThan(100);
    expect(radio.filteredCurve).not.toEqual(underwater.filteredCurve);
    expect(radio.responseCurve).not.toEqual(underwater.responseCurve);
    const phone = await drawPreset('3');
    expect(phone.fields).toEqual([300, -36, 1500, 0, 3400, -36]);
    expect(phone.activated).toEqual(['true', 'false', 'true']);
    expect(phone.filteredCurve).not.toEqual(radio.filteredCurve);
    expect(phone.responseCurve).not.toEqual(radio.responseCurve);
    const original = await drawPreset('0');
    expect(original.filtered).toBe(false);
    expect(original.fields).toEqual([250, 0, 1000, 0, 4000, 0]);
    expect(original.activated).toEqual(['false', 'false', 'false']);
    expect(original.filteredCurve).toBeUndefined();
    drawing.beginPath.mockReset();
    drawing.stroke.mockReset();
  });

  it('přetáhne střed na −48 dB a po zrušení tažení další pohyb ignoruje', async () => {
    await click('Spustit nahrávání');
    await click('Zastavit nahrávání');
    const chart = container.querySelector('.spectrum')!;
    await act(async () =>
      chart
        .querySelector<HTMLInputElement>('.analysis-controls input')
        ?.click(),
    );
    const point = chart.querySelectorAll<HTMLButtonElement>('.eq-point')[1];
    const parent = point.parentElement!;
    vi.spyOn(parent, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 400,
      height: 100,
    } as DOMRect);
    const capture = vi.fn();
    point.setPointerCapture = capture;
    async function pointer(type: string, x: number, y: number) {
      const event = new MouseEvent(type, {
        bubbles: true,
        clientX: x,
        clientY: y,
      });
      Object.defineProperties(event, {
        pointerId: { value: 17 },
        isPrimary: { value: true },
        pointerType: { value: 'touch' },
      });
      await act(async () => point.dispatchEvent(event));
    }
    await pointer('pointerdown', 235, 33);
    expect(capture).toHaveBeenCalledWith(17);
    await pointer('pointermove', 280, 5);
    expect(point.getAttribute('aria-pressed')).toBe('true');
    const frequency = chart.querySelector<HTMLInputElement>(
      '[aria-label="Středy v Hz"]',
    )!;
    expect(frequency.valueAsNumber).toBeGreaterThan(1000);
    const gain = chart.querySelector<HTMLInputElement>(
      '[aria-label="Středy zesílení v dB"]',
    )!;
    expect(gain.valueAsNumber).toBeGreaterThan(9);
    await pointer('pointermove', 280, 130);
    expect(gain.valueAsNumber).toBe(-48);
    expect(point.style.top).toBe('100%');
    await pointer('pointercancel', 280, 130);
    const value = point.getAttribute('aria-label');
    await pointer('pointermove', 0, 100);
    expect(point.getAttribute('aria-label')).toBe(value);
    expect(
      chart.querySelector('.spectrum-tooltip')?.hasAttribute('hidden'),
    ).toBe(true);
  });

  it('vykresluje jen vybrané spektrum a nezávisle přepíná charakteristiku', async () => {
    await click('Spustit nahrávání');
    await click('Zastavit nahrávání');
    const chart = container.querySelector('.spectrum')!;
    await act(async () =>
      chart
        .querySelector<HTMLInputElement>('.analysis-controls input')
        ?.click(),
    );
    const [original, filtered, curve] =
      chart.querySelectorAll<HTMLInputElement>('.eq-legend input');
    const strokeColors: string[] = [];
    drawing.stroke.mockImplementation(() => {
      strokeColors.push(
        (drawing as unknown as CanvasRenderingContext2D).strokeStyle as string,
      );
    });
    function repaint() {
      strokeColors.length = 0;
      raf.mock.lastCall?.[0](performance.now());
    }
    expect([original.checked, filtered.checked, curve.checked]).toEqual([
      false,
      true,
      true,
    ]);
    await act(async () => original.click());
    expect([original.checked, filtered.checked, curve.checked]).toEqual([
      true,
      false,
      true,
    ]);
    expect(strokeColors).toContain('#87c4f6');
    expect(strokeColors).not.toContain('#ffad9d');
    await act(async () => filtered.click());
    repaint();
    expect([original.checked, filtered.checked, curve.checked]).toEqual([
      false,
      true,
      true,
    ]);
    expect(strokeColors).toContain('#ffad9d');
    expect(strokeColors).not.toContain('#87c4f6');
    strokeColors.length = 0;
    await act(async () => curve.click());
    expect(strokeColors).toContain('#ffad9d');
    expect(strokeColors).not.toContain('#c9b5ed');
    strokeColors.length = 0;
    await act(async () => filtered.click());
    expect(strokeColors).not.toContain('#ffad9d');
    expect(strokeColors).not.toContain('#87c4f6');
    drawing.stroke.mockReset();
  });

  it('ignoruje pozdní načtení po nahrání a smazání', async () => {
    const old = monoPcm(Float32Array.of(0.1, 0.2, 0.3), 32000);
    let resolveOld!: (pcm: PcmSignal) => void;
    const pending = new Promise<PcmSignal>((resolve) => {
      resolveOld = resolve;
    });
    storage.load.mockReturnValueOnce(pending).mockReturnValueOnce(pending);
    await reload();
    await click('Spustit nahrávání');
    await click('Zastavit nahrávání');
    await click('Smazat nahrávku');
    await act(async () => resolveOld(old));
    expect(status()).toBe('Připraveno k nahrávání.');
    expect(container.querySelector('#spectrum-title')).toBeNull();
  });

  it('smaže poškozené PCM po chybě načtení a při selhání nabídne další pokus', async () => {
    let saved: Float32Array | undefined = Float32Array.of(0.1, NaN, 0.3);
    const load = async () => (saved ? monoPcm(saved, 32000) : undefined);
    storage.load.mockImplementationOnce(load).mockImplementationOnce(load);
    storage.remove.mockRejectedValueOnce(new Error('zápis zablokován'));
    let finishDelete!: () => void;
    storage.remove.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finishDelete = () => {
            saved = undefined;
            resolve();
          };
        }),
    );

    await reload();
    expect(container.querySelector('[role=alert]')?.textContent).toContain(
      'nepodařilo načíst',
    );
    expect(container.querySelector('#spectrum-title')).toBeNull();
    await click('Smazat uloženou nahrávku');
    expect(container.querySelector('[role=alert]')?.textContent).toContain(
      'nepodařilo smazat',
    );
    await click('Zkusit smazat znovu');
    expect(container.textContent).toContain('Aktualizuji místní úložiště');
    expect(container.textContent).not.toContain('Zkusit smazat znovu');
    await act(async () => finishDelete());
    expect(status()).toBe('Připraveno k nahrávání.');
    expect(container.querySelector('[role=alert]')).toBeNull();
    expect(storage.remove).toHaveBeenCalledTimes(2);
    expect(saved).toBeUndefined();

    storage.load.mockImplementationOnce(load).mockImplementationOnce(load);
    await reload();
    expect(status()).toBe('Připraveno k nahrávání.');
    expect(container.querySelector('[role=alert]')).toBeNull();
    expect(container.querySelector('#spectrum-title')).toBeNull();
  });

  it('ohlásí selhání úložiště, zachová nový záznam v paměti a umožní zkusit smazání znovu', async () => {
    storage.save.mockRejectedValueOnce(new Error('kvóta'));
    storage.remove.mockRejectedValueOnce(new Error('blokováno'));
    await click('Spustit nahrávání');
    await click('Zastavit nahrávání');
    expect(container.querySelector('[role=alert]')?.textContent).toContain(
      'nepodařilo uložit',
    );
    expect(container.querySelector('#spectrum-title')).not.toBeNull();
    await click('Smazat nahrávku');
    expect(container.querySelector('[role=alert]')?.textContent).toContain(
      'nepodařilo smazat',
    );
    await click('Zkusit smazat znovu');
    expect(container.querySelector('[role=alert]')).toBeNull();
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
        channelCount: { ideal: 1 },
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
    expect(container.textContent).toContain('Počet kanálů1');
    await click('Přehrát nahrávku');
    expect(status()).toBe('Probíhá přehrávání.');
    expect(node.start).toHaveBeenCalledTimes(1);
    expect(makeBuffer).toHaveBeenCalledWith(16001, 32000);
    expect(new Uint8Array(decode.mock.calls[0][0])).toEqual(
      Uint8Array.of(1, 2, 3, 4),
    );
    const playbackBuffer = (node as typeof node & { buffer: AudioBuffer })
      .buffer;
    expect(playbackBuffer.getChannelData(0)[16000]).toBe(-0.125);
    await click('Zastavit přehrávání');
    expect(node.stop).toHaveBeenCalledTimes(1);
    expect(status()).toBe('Nahrávka je připravena.');
    await click('Přehrát nahrávku');
    await act(async () => node.onended?.());
    expect(status()).toBe('Nahrávka je připravena.');
    await click('Smazat nahrávku');
    expect(container.querySelector('#recorder dl')).toBeNull();
    await click('Spustit nahrávání');
    expect(getUserMedia).toHaveBeenCalledTimes(2);
  });

  it('čeká na start enkodéru a přepne živý graf na výsledná PCM data', async () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
    });
    RecorderApi.delayStart = true;
    decode.mockResolvedValue(audioBuffer(159000));
    await click('Spustit nahrávání');
    await act(async () => vi.advanceTimersByTimeAsync(600));
    expect(RecorderApi.current.stop).not.toHaveBeenCalled();
    await act(async () =>
      RecorderApi.current.dispatchEvent(new Event('start')),
    );
    expect(
      container.querySelector('#recorder figcaption')?.textContent,
    ).toMatch(/Živý náhled z analyzéru/);
    expect(liveSource.connect).toHaveBeenCalledExactlyOnceWith(analyser);
    expect(analyser.getFloatTimeDomainData).toHaveBeenCalled();
    expect(drawing.lineTo).toHaveBeenCalled();
    expect(raf).toHaveBeenCalled();
    await act(async () => vi.advanceTimersByTimeAsync(9999));
    expect(RecorderApi.current.stop).not.toHaveBeenCalled();
    await act(async () => vi.advanceTimersByTimeAsync(1));
    expect(cancelFrame).toHaveBeenCalledWith(123);
    expect(liveSource.disconnect).toHaveBeenCalledTimes(1);
    expect(analyser.disconnect).toHaveBeenCalledTimes(1);
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(
      container.querySelector('#recorder figcaption')?.textContent,
    ).toMatch(/celé nahrávky/);
    expect(container.textContent).toContain('Délka4,969 s');
  });

  it('zastaví po 10000 ms a vynutí horní mez na dekódovaných vzorcích', async () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
    });
    decode.mockResolvedValue(audioBuffer(325000));
    await click('Spustit nahrávání');
    await act(async () => vi.advanceTimersByTimeAsync(9999));
    expect(RecorderApi.current.stop).not.toHaveBeenCalled();
    await act(async () => vi.advanceTimersByTimeAsync(1));
    expect(RecorderApi.current.stop).toHaveBeenCalledTimes(1);
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(container.textContent).toMatch(/320\s000/);
    expect(container.textContent).toContain('Délka10 s');
    expect(stored?.frameCount).toBe(320000);
    await reload();
    await click('Přehrát nahrávku');
    expect(makeBuffer).toHaveBeenLastCalledWith(320000, 32000);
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
      expect(container.querySelector('#recorder dl')).toBeNull();
      expect(track.stop).toHaveBeenCalledTimes(1);
      expect(close).toHaveBeenCalledTimes(failure === 'blob' ? 1 : 2);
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
    expect(container.querySelector('#recorder dl')).not.toBeNull();
    expect(node.start).not.toHaveBeenCalled();
    await click('Přehrát nahrávku');
    expect(status()).toBe('Probíhá přehrávání.');
  });

  it('při skrytí stránky bezpečně zruší probíhající nahrávání', async () => {
    await click('Spustit nahrávání');
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    await act(async () =>
      document.dispatchEvent(new Event('visibilitychange')),
    );
    expect(track.stop).toHaveBeenCalledOnce();
    expect(status()).not.toBe('Probíhá nahrávání.');
    expect(storage.save).not.toHaveBeenCalled();
    hidden.mockReturnValue(false);
    await act(async () =>
      document.dispatchEvent(new Event('visibilitychange')),
    );
    expect(getUserMedia).toHaveBeenCalledOnce();
  });

  it('při pagehide zruší i čekající oprávnění a uvolní pozdě získaný stream', async () => {
    let permit!: (stream: unknown) => void;
    getUserMedia.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          permit = resolve;
        }),
    );
    await click('Spustit nahrávání');
    await act(async () => window.dispatchEvent(new Event('pagehide')));
    await act(async () => permit({ getTracks: () => [track] }));
    expect(track.stop).toHaveBeenCalledOnce();
    expect(decode).not.toHaveBeenCalled();
  });

  it('při přechodu na pozadí pozastaví přehrávání bez automatického pokračování', async () => {
    await click('Spustit nahrávání');
    await click('Zastavit nahrávání');
    await click('Přehrát nahrávku');
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    await act(async () =>
      document.dispatchEvent(new Event('visibilitychange')),
    );
    expect(status()).toBe('Přehrávání je pozastavené.');
    expect(node.stop).toHaveBeenCalledOnce();
    hidden.mockReturnValue(false);
    await act(async () =>
      document.dispatchEvent(new Event('visibilitychange')),
    );
    expect(node.start).toHaveBeenCalledOnce();
    expect(status()).toBe('Přehrávání je pozastavené.');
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

it('průměruje kanály do mono, zachovává vzorkovací frekvenci a omezuje délku', () => {
  const buffer = audioBuffer(130, 12.5);
  const pcm = microphonePcm(buffer);
  expect(pcm).toMatchObject({
    sampleRate: 12.5,
    channelCount: 1,
    frameCount: 125,
    duration: 10,
    source: 'microphone',
  });
  expect(pcm.channels).toEqual([new Float32Array(125).fill(-0.125)]);
  buffer.getChannelData(0)[0] = 0;
  expect(pcm.channels[0][0]).toBe(-0.125);
  buffer.getChannelData(0)[0] = Number.NaN;
  expect(() => microphonePcm(buffer)).toThrow(/neplatné vzorky/);
});
