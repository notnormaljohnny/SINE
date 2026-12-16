import {
  particleRadii,
  representativePoints,
  waveRenderLayout,
} from '../src/features/education/physics/drawWave';
import { describe, expect, it } from 'vitest';
import {
  advancePhase,
  clampProbe,
  createWave,
  DEFAULT_HZ,
  MAX_HZ,
  MIN_HZ,
  compareWavelengths,
  MAX_STRAIN,
  sampleWave,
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
    expect(wave.extent).toBeCloseTo(3 * (speed / 440));
    for (let frequency = MIN_HZ; frequency <= MAX_HZ; frequency++) {
      const current = createWave(medium, frequency, 100);
      expect(current.period).toBe(1 / frequency);
      expect(current.extent! / current.wavelength!).toBeCloseTo(3);
    }
  });

  it('ponechá zdroj ve vakuu bez přenosu a bez nedefinovaných čísel', () => {
    const wave = createWave('vacuum', 440, 65);
    expect(wave.speed).toBeNull();
    expect(wave.wavelength).toBeNull();
    expect(wave.period).toBe(1 / 440);
    expect(sampleWave(wave, 0.5, 0)).toBeNull();
    expect(wave.extent).toBeNull();
    expect(compareWavelengths(wave)).toBeNull();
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
      const dx = spacing / 1000;
      const around = (x: number) => sampleWave(wave, x, 0)!;
      for (const x of [
        wavelength,
        1.125 * wavelength,
        1.25 * wavelength,
        1.5 * wavelength,
      ]) {
        const derivative =
          (around(x + dx).displacement - around(x - dx).displacement) /
          (2 * dx);
        expect(around(x).compression).toBeCloseTo(-derivative / MAX_STRAIN, 6);
      }
      const separation = (x: number) =>
        spacing +
        around(x + spacing / 2).displacement -
        around(x - spacing / 2).displacement;
      expect(separation(wavelength)).toBeLessThan(spacing);
      expect(separation(1.5 * wavelength)).toBeGreaterThan(spacing);
      expect(around(wavelength).compression).toBe(1);
      for (let i = 0; i < 80; i++)
        expect(separation(i * spacing)).toBeGreaterThanOrEqual(
          0.9 * spacing - 1e-12,
        );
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

  it('omezí sondu na tři vlnové délky při zvětšení frekvence', () => {
    const wave = createWave('air', 500, 100);
    expect(wave.extent).toBeCloseTo(2.058);
    expect(clampProbe(3, wave.extent!)).toBeCloseTo(2.058);
    expect(clampProbe(0.1, wave.extent!)).toBe(0.1);
    expect(clampProbe(-1, wave.extent!)).toBe(0);
  });

  it.each([233, 248, 273, 288, 508, 868])(
    'udrží čitelné mezery a stabilní mřížku na ploše %d CSS px',
    (width) => {
      const { particleColumns, spatialCurve } = waveRenderLayout(width);
      expect(particleColumns).toBe(Math.min(60, Math.floor((width - 62) / 3)));
      expect(spatialCurve).toBe(true);
      const ids = Array.from({ length: particleColumns }, (_, i) => i);
      const plotWidth = width - 62;
      const largestRadius = particleRadii(plotWidth / particleColumns).tracked;
      for (const medium of ['air', 'water', 'steel'] as const) {
        for (const hz of [20, 200, 259, 260, 261, 500]) {
          const wave = createWave(medium, hz, 100);
          const points = representativePoints(particleColumns, wave.extent!);
          expect(points.map(({ id }) => id)).toEqual(ids);
          expect(points[0].x).toBeCloseTo(wave.extent! / (2 * particleColumns));
          for (const cycle of [0, 0.125, 0.25, 0.75]) {
            const time = cycle * wave.period;
            const pixels = points.map(
              ({ x }) =>
                ((x + sampleWave(wave, x, time)!.displacement) * plotWidth) /
                wave.extent!,
            );
            for (let i = 1; i < pixels.length; i++) {
              expect(pixels[i] - pixels[i - 1]).toBeGreaterThan(
                2 * largestRadius,
              );
            }
          }
          expect(points).toEqual(
            representativePoints(particleColumns, wave.extent!),
          );
        }
      }
    },
  );

  it('omezí hustotu pouze při změně rozměrů a porovnává vlny ve společném měřítku', () => {
    expect(waveRenderLayout(130)).toEqual({
      particleColumns: 0,
      spatialCurve: true,
    });
    expect(waveRenderLayout(99)).toEqual({
      particleColumns: 0,
      spatialCurve: false,
    });
    for (const [medium, speed] of [
      ['air', 343],
      ['water', 1480],
      ['steel', 5960],
    ] as const) {
      for (const hz of [100, 200, 400, 500]) {
        const { reference, current, extent } = compareWavelengths(
          createWave(medium, hz, 0),
        )!;
        expect(reference).toBeCloseTo(speed / DEFAULT_HZ);
        expect(current).toBeCloseTo(speed / hz);
        expect(extent).toBe(Math.max(reference, current));
        expect(current / extent / (reference / extent)).toBeCloseTo(
          DEFAULT_HZ / hz,
        );
      }
    }
  });

  it('přepočte zpomalený uplynulý čas na fázi a správně naváže přes celý kmit', () => {
    expect(advancePhase(0.8, 100, 440, 1000)).toBeCloseTo(0.844);
    expect(advancePhase(0.9, 100, 1000, 500)).toBeCloseTo(0.1);
  });
});
