import { waveRenderLayout } from '../src/features/education/physics/drawWave';
import { describe, expect, it } from 'vitest';
import {
  advancePhase,
  clampProbe,
  createWave,
  DEFAULT_HZ,
  MAX_HZ,
  MIN_HZ,
  displacementLimit,
  sampleWave,
  waveView,
} from '../src/features/education/physics/waveModel';

describe('model podélné vlny', () => {
  it.each([
    ['air', 343],
    ['water', 1480],
    ['steel', 5960],
  ] as const)('odvodí periodu a vlnovou délku pro %s', (medium, speed) => {
    const wave = createWave(medium, 440, 65);
    expect(wave.period).toBeCloseTo(1 / 440, 10);
    expect(wave.wavelength).toBeCloseTo(speed / 440, 10);
    expect(wave.wavelength! * wave.hz).toBeCloseTo(speed);
    const automatic = waveView(wave, null, 2);
    expect(automatic.extent).toBeCloseTo(wave.wavelength! * 3);
    expect(automatic.waveCount).toBeCloseTo(3);
    for (let frequency = MIN_HZ; frequency <= MAX_HZ; frequency++) {
      const view = waveView(createWave(medium, frequency, 100), null, 2);
      expect(waveRenderLayout(view.waveCount, 288)).toEqual({
        particleColumns: 60,
        spatialCurve: true,
      });
    }
  });

  it('ponechá zdroj ve vakuu bez přenosu a bez nedefinovaných čísel', () => {
    const wave = createWave('vacuum', 440, 65);
    expect(wave.speed).toBeNull();
    expect(wave.wavelength).toBeNull();
    expect(wave.period).toBe(1 / 440);
    expect(sampleWave(wave, 0.5, 0)).toBeNull();
    expect(waveView(wave, null, 3)).toEqual({ extent: 3, waveCount: null });
    expect(waveView(wave, 2, 3)).toEqual({ extent: 2, waveCount: null });
  });

  it('použije nulovou amplitudu a bezpečně omezí krajní nastavení', () => {
    const still = createWave('air', 1, -10);
    expect([still.hz, still.amplitude]).toEqual([20, 0]);
    const sample = sampleWave(still, 0.1, 0.005)!;
    expect(Math.abs(sample.displacement)).toBe(0);
    expect(Math.abs(sample.compression)).toBe(0);
    const max = createWave('air', 3000, 110);
    expect([max.hz, max.amplitude]).toEqual([500, 1]);
  });

  it('šíří stejnou fázi doprava a opakuje ji po jedné periodě i vlnové délce', () => {
    const wave = createWave('water', 370, 88);
    const x = 0.2;
    const time = 0.013;
    const shift = 0.2 * wave.period;
    const original = sampleWave(wave, x, time)!;
    for (const [otherX, otherTime] of [
      [x + wave.speed! * shift, time + shift],
      [x + wave.wavelength!, time],
      [x, time + wave.period],
    ]) {
      const sample = sampleWave(wave, otherX, otherTime)!;
      expect(sample.displacement).toBeCloseTo(original.displacement, 10);
      expect(sample.compression).toBeCloseTo(original.compression, 10);
    }
    expect(
      sampleWave(wave, x - wave.speed! * shift, time + shift)?.compression,
    ).not.toBeCloseTo(original.compression, 2);
  });

  it.each([20, 200, 500])(
    'tlak odpovídá zhuštění a částice se nepředbíhají při %d Hz',
    (hz) => {
      const wave = createWave('air', hz, 100);
      const wavelength = wave.wavelength!;
      const spacing = wavelength / 12;
      const limit = displacementLimit(wavelength, spacing);
      const dx = spacing / 1000;
      const around = (x: number) => sampleWave(wave, x, 0, limit)!;
      for (const x of [
        wavelength,
        1.125 * wavelength,
        1.25 * wavelength,
        1.5 * wavelength,
      ]) {
        const derivative =
          (around(x + dx).displacement - around(x - dx).displacement) /
          (2 * dx);
        expect(around(x).compression).toBeCloseTo(
          (-derivative * wavelength) / (2 * Math.PI * limit),
          6,
        );
      }
      const separation = (x: number) =>
        spacing +
        around(x + spacing / 2).displacement -
        around(x - spacing / 2).displacement;
      expect(separation(wavelength)).toBeLessThan(spacing);
      expect(separation(1.5 * wavelength)).toBeGreaterThan(spacing);
      expect(around(wavelength).compression).toBe(1);
      for (let i = 0; i < 80; i++)
        expect(separation(i * spacing)).toBeGreaterThanOrEqual(0.4 * spacing);
    },
  );

  it('čte stejnou fázi v místě sondy a čase a při posunutí změní fázi', () => {
    for (const wave of [
      createWave('air', 440, 75),
      createWave('steel', 400, 20),
      createWave('water', 300, 0),
    ]) {
      const x = wave.wavelength! / 5;
      const time = 0.2 * wave.period;
      const space = (position: number) =>
        sampleWave(wave, position, time)!.compression;
      const history = (r: number) =>
        sampleWave(wave, x, time + (r - 1) * 3 * wave.period)!.compression;
      expect(history(1)).toBe(space(x));
      expect(history(0)).toBeCloseTo(space(x), 9);
      expect(space(x)).toBeCloseTo(wave.amplitude, 9);
      expect(space(x + wave.wavelength! / 2)).toBeCloseTo(-wave.amplitude, 9);
    }
  });

  it('zmrazí rozsah, skryje nerozlišitelné vlny a omezí sondu na viditelnou osu', () => {
    const initial = waveView(createWave('steel', 20, 100), null, 2);
    const fixed = waveView(createWave('air', 500, 100), initial.extent, 2);
    expect(fixed.extent).toBe(894);
    expect(fixed.waveCount).toBeCloseTo(894 / (343 / 500));
    for (const medium of ['water', 'air'] as const) {
      const dense = waveView(createWave(medium, 500, 100), initial.extent, 2);
      expect(waveRenderLayout(dense.waveCount, 868)).toEqual({
        particleColumns: 0,
        spatialCurve: false,
      });
    }
    const automatic = waveView(createWave('air', 500, 100), null, 2);
    expect(automatic.extent).toBeCloseTo(2.058);
    expect(clampProbe(3, automatic.extent)).toBeCloseTo(automatic.extent);
    expect(clampProbe(0.1, automatic.extent)).toBe(0.1);
    expect(clampProbe(-1, automatic.extent)).toBe(0);
  });

  it('v pevném rozsahu ze 200 Hz pokryje nový rozsah a oddělí limity vykreslení', () => {
    const { extent } = waveView(createWave('air', DEFAULT_HZ, 100), null, 2);
    expect(extent).toBeCloseTo(5.145);
    for (const medium of ['air', 'water', 'steel', 'vacuum'] as const) {
      expect(createWave(medium, 19, 100).hz).toBe(MIN_HZ);
      expect(createWave(medium, 501, 100).hz).toBe(MAX_HZ);
      for (const frequency of [20, 100, 200, 300, 400, 500]) {
        const view = waveView(createWave(medium, frequency, 100), extent, 2);
        expect(view.extent).toBe(extent);
        expect(waveRenderLayout(view.waveCount, 288)).toEqual(
          medium === 'vacuum'
            ? { particleColumns: 0, spatialCurve: false }
            : {
                particleColumns:
                  medium === 'air' && frequency === 500 ? 75 : 60,
                spatialCurve: true,
              },
        );
      }
    }
    const narrow = waveView(createWave('air', 500, 100), extent, 2);
    expect(waveRenderLayout(narrow.waveCount, 248)).toEqual({
      particleColumns: 0,
      spatialCurve: true,
    });
    expect(waveRenderLayout(narrow.waveCount, 140)).toEqual({
      particleColumns: 0,
      spatialCurve: false,
    });
    expect(waveRenderLayout(18, 2000).particleColumns).toBe(180);
    expect(waveRenderLayout(19, 2000).particleColumns).toBe(0);
  });

  it('přepočte zpomalený uplynulý čas na fázi a správně naváže přes celý kmit', () => {
    expect(advancePhase(0.8, 100, 440, 1000)).toBeCloseTo(0.844);
    expect(advancePhase(0.9, 100, 1000, 500)).toBeCloseTo(0.1);
  });
});
