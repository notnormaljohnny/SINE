import { expect, it } from 'vitest';
import {
  bandLimits,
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
  amplitude = 0.05,
) {
  const x = Float32Array.from(
    { length: rate / 4 },
    (_, i) => amplitude * Math.sin((2 * Math.PI * hz * i) / rate),
  );
  const out = new Float32Array(rate / 8);
  filterWindow(x, x.length - out.length, out, settings, rate, amplitude);
  const energy = (samples: Float32Array) =>
    samples.reduce((sum, value) => sum + value ** 2, 0);
  return (
    10 * Math.log10(energy(out) / energy(x.subarray(x.length - out.length)))
  );
}

const active = { ...DEFAULT_EQ, enabled: true };
const bass = setBand(active, 0, { hz: 400, gain: 12, on: true }, 48000);
const highs = setBand(active, 2, { hz: 3000, gain: 12, on: true }, 48000);
const dark = setBand(active, 2, { hz: 100, gain: -48, on: true }, 48000);
const thin = setBand(active, 0, { hz: 10000, gain: -48, on: true }, 48000);
const mid = setBand(active, 1, { gain: -8, on: true }, 48000);
const radio = EQ_PRESETS[2].settings;

it.each([32000, 48000, 96000])(
  'shoduje měřenou sinusoidu s charakteristikou při %d Hz',
  (rate) => {
    for (const [settings, hz] of [
      [bass, 50],
      [bass, 400],
      [highs, 12000],
      [dark, 1000],
      [thin, 250],
      [mid, 1000],
      [radio, 1400],
    ] as const) {
      const expected =
        responseDb(eqCoefficients(settings, rate), hz, rate) +
        20 * Math.log10(outputGain(settings, rate, 0.05));
      expect(measure(settings, hz, rate)).toBeCloseTo(expected, 1);
    }
    expect(measure(bass, 50, rate)).toBeCloseTo(12, 0);
    expect(measure(highs, 12000, rate)).toBeGreaterThan(11.9);
    expect(measure(dark, 1000, rate)).toBeLessThan(-46);
    expect(measure(dark, 20, rate)).toBeGreaterThan(-2);
    expect(measure(thin, 250, rate)).toBeLessThan(-47);
    expect(measure(thin, 14000, rate)).toBeGreaterThan(-24);
  },
);

it.each([8000, 16000, 48000, 96000])(
  'zachová stabilní špičkový filtr při −48 dB a vzorkovací frekvenci %d Hz',
  (rate) => {
    const { min, max } = bandLimits(1, rate);
    const impulse = new Float32Array(rate / 4);
    impulse[0] = 0.5;
    const output = new Float32Array(impulse.length);
    for (const hz of [min, 1000, max]) {
      const settings = setBand(active, 1, { hz, gain: -48, on: true }, rate);
      const coefficients = eqCoefficients(settings, rate);
      expect(responseDb(coefficients, hz, rate)).toBeCloseTo(-48, 6);
      expect(responseDb(coefficients, 0, rate)).toBeCloseTo(0, 6);
      expect(responseDb(coefficients, rate / 2, rate)).toBeCloseTo(0, 6);
      filterWindow(impulse, 0, output, settings, rate, impulse[0]);
      expect(
        output.every(
          (value) => Number.isFinite(value) && Math.abs(value) <= 0.5,
        ),
      ).toBe(true);
      // For a real monic quadratic these conditions put both poles
      // strictly inside the unit circle, even just below Nyquist.
      const [, , , a1, a2] = coefficients[1]!;
      expect(Math.abs(a2)).toBeLessThan(1);
      expect(1 + a1 + a2).toBeGreaterThan(0);
      expect(1 - a1 + a2).toBeGreaterThan(0);
      const tailPeak = (start: number) =>
        output
          .subarray(start, start + 128)
          .reduce((max, value) => Math.max(max, Math.abs(value)), 0);
      expect(tailPeak(output.length - 128)).toBeLessThanOrEqual(
        tailPeak(Math.floor(output.length / 2)),
      );
    }
    const tuned = setBand(active, 1, { hz: 1000, gain: -48, on: true }, rate);
    expect(measure(tuned, 1000, rate)).toBeCloseTo(-48, 1);
  },
);

it('rozliší všechny zvukové předvolby na témže vícetónovém PCM', () => {
  const rate = 48000;
  const frequencies = [120, 440, 1400, 6400];
  const input = Float32Array.from({ length: rate / 2 }, (_, frame) =>
    frequencies.reduce(
      (sum, hz) => sum + 0.055 * Math.sin((2 * Math.PI * hz * frame) / rate),
      0,
    ),
  );
  const start = input.length / 2;
  const output = new Float32Array(start);

  const gains = EQ_PRESETS.map(({ settings }) => {
    filterWindow(input, start, output, settings, rate, 0.22);
    return frequencies.map((hz) => {
      let real = 0;
      let imaginary = 0;
      for (let frame = 0; frame < output.length; frame++) {
        const angle = (2 * Math.PI * hz * frame) / rate;
        real += output[frame] * Math.cos(angle);
        imaginary += output[frame] * Math.sin(angle);
      }
      const measured =
        20 *
        Math.log10((2 * Math.hypot(real, imaginary)) / (output.length * 0.055));
      expect(measured).toBeCloseTo(
        responseDb(eqCoefficients(settings, rate), hz, rate),
        1,
      );
      return measured;
    });
  });
  const [original, underwater, radio, phone] = gains;
  original.forEach((value) => expect(value).toBeCloseTo(0, 5));
  expect(underwater[0]).toBeGreaterThan(2);
  expect(underwater[3]).toBeLessThan(-35);
  expect(radio[0]).toBeLessThan(-34);
  expect(radio[2]).toBeGreaterThan(1.5);
  expect(radio[3]).toBeLessThan(-29);
  expect(phone[1]).toBeGreaterThan(radio[1] + 4);
  expect(phone[2]).toBeLessThan(radio[2] - 5);
  expect(phone[3]).toBeLessThan(-28);
});

it('kombinuje účinky v dB a zachová původní vzorky při bypassu nebo při nulovém gainu', () => {
  const rate = 48000;
  const hz = 500;
  const combined = eqCoefficients(radio, rate);
  expect(responseDb(combined, hz, rate)).toBeCloseTo(
    combined.reduce((sum, filter) => sum + responseDb([filter], hz, rate), 0),
  );
  const samples = Float32Array.of(1.05, -0.5, 0.1);
  const result = new Float32Array(samples.length);
  const zero = setBand(active, 0, { on: true, gain: 0 }, rate);
  for (const settings of [{ ...radio, enabled: false }, active, zero]) {
    expect(responseDb(eqCoefficients(settings, rate), hz, rate)).toBe(0);
    filterWindow(samples, 0, result, settings, rate, 1.05);
    expect(result).toEqual(samples);
  }
});

it('při společném zesílení ponechá tichý vstup bez kompenzace a chrání silný vstup', () => {
  const rate = 48000;
  let boosted = setBand(bass, 1, { gain: 12, on: true }, rate);
  boosted = setBand(boosted, 2, { gain: 12, on: true }, rate);
  expect(outputGain(boosted, rate, 0.01)).toBe(1);
  expect(outputGain(boosted, rate, 1)).toBeCloseTo(0.875 * 10 ** (-36 / 20));
  const result = new Float32Array(3);
  filterWindow(Float32Array.of(10, -5, 3), 0, result, boosted, rate, 10);
  expect(result.every((sample) => Math.abs(sample) < 1)).toBe(true);
});

it('omezuje krajní polohy a mapuje frekvenci a zesílení nezávisle', () => {
  const rate = 8000;
  let settings = setBand(radio, 0, { hz: 12000, gain: -100 }, rate);
  settings = setBand(settings, 2, { hz: 1, gain: 50 }, rate);
  settings = setBand(settings, 1, { gain: -100 }, rate);
  expect(settings.bands.map(({ hz }) => hz)).toEqual([3992, 1400, 100]);
  expect(settings.bands.map(({ gain }) => gain)).toEqual([-48, -48, 12]);
  expect(Number.isFinite(measure(settings, 1500, rate))).toBe(true);
  for (const hz of [20, 200, 2000, 20000])
    expect(frequencyAt(frequencyRatio(hz, 20000), 20000)).toBeCloseTo(hz);
  for (const db of [-48, -12, 0, 12])
    expect(gainAt(gainRatio(db))).toBeCloseTo(db);
  expect(gainAt(-1)).toBe(12);
  expect(gainAt(1)).toBe(-48);
});
