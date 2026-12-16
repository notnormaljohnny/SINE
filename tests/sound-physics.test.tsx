// @vitest-environment jsdom
import { act, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';

describe('Fyzika zvuku v aplikaci', () => {
  let root: Root;
  let container: HTMLDivElement;
  let width: number;
  let resize: () => void;
  let frames: Map<number, FrameRequestCallback>;
  const drawing = {
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    fillText: vi.fn(),
  };
  const disconnect = vi.fn();
  const storage = {
    load: vi.fn(async () => undefined),
    save: vi.fn(async () => {}),
    remove: vi.fn(async () => {}),
  };

  function button(label: string) {
    return [...container.querySelectorAll('button')].find(
      (candidate) => candidate.textContent === label,
    )!;
  }
  async function click(label: string) {
    await act(async () => button(label).click());
  }
  function select(index: number, value: string) {
    return act(async () => {
      const field = container.querySelectorAll('#physics select')[index];
      (field as HTMLSelectElement).value = value;
      field.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }
  function setInput(field: HTMLInputElement, value: string) {
    return act(async () => {
      const setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )!.set!;
      setter.call(field, value);
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }
  function step(timestamp: number) {
    const next = [...frames.values()];
    frames.clear();
    next.forEach((frame) => frame(timestamp));
  }
  const metrics = () =>
    [...container.querySelectorAll('#physics dd')].map(
      (item) => item.textContent,
    );
  const position = () =>
    container.querySelector<HTMLInputElement>(
      '#physics input[aria-label^="Poloha sondy"]',
    )!;

  beforeEach(async () => {
    vi.clearAllMocks();
    width = 400;
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    let next = 0;
    frames = new Map();
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames.set(++next, callback);
      return next;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resize = callback;
        }
        observe() {}
        disconnect = disconnect;
      },
    );
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    vi.spyOn(
      HTMLCanvasElement.prototype,
      'clientWidth',
      'get',
    ).mockImplementation(() => width);
    vi.spyOn(
      HTMLCanvasElement.prototype,
      'clientHeight',
      'get',
    ).mockReturnValue(144);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      drawing as unknown as CanvasRenderingContext2D,
    );
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () =>
      root.render(
        <StrictMode>
          <App storage={storage} />
        </StrictMode>,
      ),
    );
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    expect(frames.size).toBe(0);
    container.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('otevře simulaci, ovládá všechny čtyři záložky a pozastaví skrytou animaci', async () => {
    expect(container.querySelector('[aria-selected=true]')?.id).toBe(
      'tab-physics',
    );
    expect(container.querySelector('#physics')?.hasAttribute('hidden')).toBe(
      false,
    );
    expect(frames.size).toBe(1);
    const tabs = [
      ...container.querySelectorAll<HTMLButtonElement>('[role=tab]'),
    ];
    expect(tabs.map(({ id }) => id)).toEqual([
      'tab-physics',
      'tab-recorder',
      'tab-fourier',
      'tab-synthesis',
    ]);
    let current = tabs[0];
    current.focus();
    for (const [key, index] of [
      ['ArrowRight', 1],
      ['ArrowRight', 2],
      ['End', 3],
      ['Home', 0],
    ] as const) {
      await act(async () =>
        current.dispatchEvent(
          new KeyboardEvent('keydown', { key, bubbles: true }),
        ),
      );
      current = tabs[index];
      expect(document.activeElement).toBe(current);
      expect(current.getAttribute('aria-selected')).toBe('true');
      expect(frames.size).toBe(index === 0 ? 1 : 0);
    }
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(frames.size).toBe(0);
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(frames.size).toBe(1);
    step(100);
    expect(frames.size).toBe(1);
    expect(disconnect).toHaveBeenCalled();
  });

  it('přepočítá prostředí, frekvenci a polohu sondy a obnoví měřítko', async () => {
    expect(metrics()).toEqual(['200 Hz', '5 ms', '1,715 m', '343 m/s']);
    const frequency = container.querySelector<HTMLInputElement>(
      '#physics input[type=number]',
    )!;
    await select(0, 'steel');
    expect(metrics().slice(0, 3)).toEqual(['200 Hz', '5 ms', '29,8 m']);
    expect(position().valueAsNumber).toBe(1);
    await select(1, 'fixed');
    const extent = position().max;
    await setInput(position(), '4');
    await setInput(frequency, '500');
    await select(0, 'air');
    expect(position().max).toBe(extent);
    expect(
      container.querySelector('#physics [role=status]')?.textContent,
    ).toContain('příliš malé');
    expect(container.querySelectorAll('#physics canvas')).toHaveLength(2);
    await click('Vrátit automatické měřítko');
    expect(position().valueAsNumber).toBeCloseTo(2.058);
    expect(container.querySelectorAll('#physics canvas')).toHaveLength(3);
    await select(0, 'vacuum');
    expect(metrics()).toEqual([
      '500 Hz',
      '2 ms',
      'Nedefinovaná',
      'Zvuk se nešíří',
    ]);
    expect(container.querySelectorAll('#physics canvas')).toHaveLength(1);
    expect(position()).toBeNull();
    await click('Obnovit výchozí nastavení');
    expect(frequency.value).toBe('200');
    expect(Number(position().max)).toBeCloseTo(5.145);
    expect(position().valueAsNumber).toBe(1);
    expect(frames.size).toBe(1);
  });

  it('při pevném měřítku kreslí adaptivní řady a v úzkém okně zachová prostorový graf', async () => {
    await click('Pozastavit animaci');
    width = 288;
    await act(async () => resize());
    await select(1, 'fixed');
    const extent = position().max;
    const frequency = container.querySelector<HTMLInputElement>(
      '#physics input[type=number]',
    )!;
    const amplitude = container.querySelector<HTMLInputElement>(
      '#physics input[max="100"]',
    )!;
    const phase = container.querySelector<HTMLInputElement>(
      '#physics input[max="360"]',
    )!;
    const highlight = container.querySelector<HTMLInputElement>(
      '#physics .physics-check input',
    )!;
    const columns = () => drawing.arc.mock.calls.filter(([, y]) => y === 33);
    await setInput(amplitude, '100');
    for (const [hz, count] of [
      [20, 60],
      [100, 60],
      [200, 60],
      [300, 60],
      [400, 60],
      [500, 75],
    ]) {
      drawing.arc.mockClear();
      await setInput(frequency, String(hz));
      expect(columns()).toHaveLength(count);
      expect(position().max).toBe(extent);
      expect(container.querySelectorAll('#physics canvas')).toHaveLength(3);
    }
    const before = columns().map(([x]) => x as number);
    drawing.arc.mockClear();
    await setInput(phase, '90');
    const after = columns().map(([x]) => x as number);
    expect(after).toHaveLength(before.length);
    expect(after).not.toEqual(before);
    for (let i = 1; i < after.length; i++)
      expect(after[i]).toBeGreaterThan(after[i - 1]);
    const markers = drawing.arc.mock.calls.slice(-2);
    expect(markers[0][1]).toBeCloseTo(markers[1][1], 10);
    drawing.arc.mockClear();
    await act(async () => highlight.click());
    expect(columns()).toHaveLength(75);
    expect(new Set(columns().map(([, , radius]) => radius)).size).toBe(1);

    width = 248;
    drawing.arc.mockClear();
    await act(async () => resize());
    expect(highlight.disabled).toBe(true);
    expect(columns()).toHaveLength(0);
    expect(container.querySelectorAll('#physics canvas')).toHaveLength(3);
    expect(position().max).toBe(extent);
    await click('Vrátit automatické měřítko');
    expect(highlight.disabled).toBe(false);
    expect(position().max).not.toBe(extent);
    expect(frames.size).toBe(0);
  });

  it('omezí zadání mimo rozsah při opuštění pole a synchronizuje oba vstupy', async () => {
    const field = container.querySelector<HTMLInputElement>(
      '#physics input[type=number]',
    )!;
    const slider =
      container.querySelector<HTMLInputElement>('#physics-frequency')!;
    for (const input of [field, slider]) {
      expect([input.min, input.max, input.value]).toEqual(['20', '500', '200']);
    }
    for (const [invalid, previous, clamped] of [
      ['501', '200', '500'],
      ['19', '500', '20'],
    ]) {
      field.focus();
      await setInput(field, invalid);
      expect(field.validity.valid).toBe(false);
      expect(slider.value).toBe(previous);
      await act(async () => field.blur());
      expect([field.value, slider.value]).toEqual([clamped, clamped]);
    }
    await setInput(slider, '300');
    expect(field.value).toBe('300');
  });

  it('pozastaví fázi, posune ji ručně a kreslí shodný bod obou grafů', async () => {
    step(0);
    step(50);
    expect(frames.size).toBe(1);
    await click('Pozastavit animaci');
    expect(frames.size).toBe(0);
    const sliders = () => [
      ...container.querySelectorAll<HTMLInputElement>(
        '#physics input[type=range]',
      ),
    ];
    const slider = sliders()[2];
    expect(slider.valueAsNumber).toBe(4);
    await setInput(slider, '90');
    expect(slider.valueAsNumber).toBe(90);
    function probeMarkers() {
      return drawing.arc.mock.calls.slice(-2).map((args) => args[1] as number);
    }
    const before = probeMarkers();
    expect(before[0]).toBeCloseTo(before[1], 10);
    await setInput(position(), '0.5');
    const moved = probeMarkers();
    expect(moved[0]).toBeCloseTo(moved[1], 10);
    expect(moved[0]).not.toBeCloseTo(before[0]);
    await setInput(sliders()[1], '0');
    expect(probeMarkers()).toEqual([72.5, 72.5]);
    await select(2, '500');
    expect(container.querySelector('#physics')?.textContent).toContain(
      '500× pomaleji',
    );
    await click('Spustit animaci');
    expect(frames.size).toBe(1);
    step(5000);
    step(5050);
    await click('Pozastavit animaci');
    expect(sliders()[2].valueAsNumber).toBe(97);
  });
});
