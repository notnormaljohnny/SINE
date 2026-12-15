import { expect, it } from 'vitest';
import {
  DEFAULT_EQ,
  EQ_PRESETS,
  eqCoefficients,
  filterWindow,
  outputGain,
  responseDb,
  setBand,
  type EqSettings,
} from '../src/dsp/equalizer';
import { gainAt, gainRatio } from '../src/features/equalizer/EqualizerControls';
import {
  frequencyAt,
  frequencyRatio,
} from '../src/features/analyzer/spectrumScale';

function measure(
  settings: EqSettings,
  hz: number,
  rate: number,
  amplitude = 0.1,
) {
  const x = Float32Array.from(
    { length: rate / 4 },
    (_, i) => amplitude * Math.sin((2 * Math.PI * hz * i) / rate),
  );
  const out = new Float32Array(rate / 8);
  filterWindow(x, x.length - out.length, out, settings, rate);
  const energy = (samples: Float32Array) =>
    samples.reduce((sum, value) => sum + value ** 2, 0);
  return (
    10 * Math.log10(energy(out) / energy(x.subarray(x.length - out.length)))
  );
}

const high = setBand(
  { ...DEFAULT_EQ, enabled: true },
  0,
  { hz: 500, on: true },
  48000,
);
const low = EQ_PRESETS[1].settings;
const mid = setBand(
  { ...DEFAULT_EQ, enabled: true, gain: -8 },
  1,
  { on: true },
  48000,
);
const radio = EQ_PRESETS[2].settings;

it.each([32000, 48000, 96000])(
  'shoduje měřenou sinusoidu s charakteristikou a ochranou při %d Hz',
  (rate) => {
    for (const [settings, hz] of [
      [high, 100],
      [high, 500],
      [low, 4000],
      [low, 800],
      [mid, 1000],
      [radio, 1400],
    ] as const) {
      const expected =
        responseDb(eqCoefficients(settings, rate), hz, rate) +
        20 * Math.log10(outputGain(settings, rate));
      expect(measure(settings, hz, rate)).toBeCloseTo(expected, 1);
    }
    expect(measure(high, 100, rate)).toBeLessThan(-26);
    expect(measure(low, 4000, rate)).toBeLessThan(-26);
    expect(responseDb(eqCoefficients(high, rate), 500, rate)).toBeCloseTo(
      -3.01,
    );
    expect(responseDb(eqCoefficients(low, rate), 800, rate)).toBeCloseTo(-3.01);
    expect(responseDb(eqCoefficients(radio, rate), 1400, rate)).toBeGreaterThan(
      3,
    );
  },
);

it('kombinuje účinky v dB, zachová původní vzorky při bypassu a omezí přebuzení', () => {
  const rate = 48000;
  const hz = 500;
  const combined = eqCoefficients(radio, rate);
  expect(responseDb(combined, hz, rate)).toBeCloseTo(
    combined.reduce((sum, filter) => sum + responseDb([filter], hz, rate), 0),
  );
  const samples = Float32Array.of(1.05, -0.5, 0.1);
  const result = new Float32Array(samples.length);
  for (const settings of [
    { ...radio, enabled: false },
    { ...DEFAULT_EQ, enabled: true },
  ]) {
    expect(responseDb(eqCoefficients(settings, rate), hz, rate)).toBe(0);
    filterWindow(samples, 0, result, settings, rate);
    expect(result).toEqual(samples);
  }
  filterWindow(Float32Array.of(10, -5, 3), 0, result, radio, rate);
  expect(result.every((sample) => Math.abs(sample) < 1)).toBe(true);
});

it('omezuje krajní polohy a mapuje frekvenci a zesílení nezávisle', () => {
  const rate = 8000;
  let settings = setBand(radio, 0, { hz: -100 }, rate);
  settings = setBand(settings, 2, { hz: 20000 }, rate);
  expect(settings.bands.map(({ hz }) => hz)).toEqual([20, 1400, 3992]);
  expect(Number.isFinite(measure(settings, 1500, rate))).toBe(true);
  for (const hz of [20, 200, 2000, 20000])
    expect(frequencyAt(frequencyRatio(hz, 20000), 20000)).toBeCloseTo(hz);
  for (const db of [-12, 0, 12]) expect(gainAt(gainRatio(db))).toBe(db);
  expect(gainAt(-1)).toBe(12);
  expect(gainAt(1)).toBe(-12);
});
