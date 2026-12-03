import { expect, it } from 'vitest';
import {
  analysisFrames,
  clampAnalysisStart,
  decompose,
  sumComponents,
} from '../src/dsp/decomposition';
import { FFT_SIZE } from '../src/dsp/spectrum';

const rate = 40960;

it('z FFT získá dvě frekvence, amplitudy a fáze vzhledem k začátku okna', () => {
  const offset = 37;
  const samples = Float32Array.from(
    { length: FFT_SIZE + 2 * offset },
    (_, i) =>
      0.5 * Math.cos((2 * Math.PI * 440 * (i - offset)) / rate + Math.PI / 3) +
      0.2 * Math.cos((2 * Math.PI * 880 * (i - offset)) / rate - Math.PI / 4),
  );
  const original = samples.slice();
  const result = decompose(samples, rate, offset, FFT_SIZE, 5)!;
  expect(result.original[0]).toBe(samples[offset]);
  expect(result.components.map(({ frequency }) => frequency)).toEqual([
    440, 880,
  ]);
  expect(result.components[0].amplitude).toBeCloseTo(0.25, 6);
  expect(result.components[0].phase).toBeCloseTo(Math.PI / 3, 6);
  expect(result.components[1].amplitude).toBeCloseTo(0.1, 6);
  expect(result.components[1].phase).toBeCloseTo(-Math.PI / 4, 6);
  const sum = sumComponents(FFT_SIZE, result.components);
  for (const index of [0, 15, 54, 118, 513, FFT_SIZE - 1]) {
    expect(sum[index]).toBeCloseTo(original[offset + index] / 2, 6);
  }
  expect(samples).toEqual(original);
});

it('zachová znaménka DC a Nyquistovy složky bez zdvojení', () => {
  const input = Float32Array.from(
    { length: FFT_SIZE },
    (_, frame) => -0.2 - 0.4 * (-1) ** frame,
  );
  const result = decompose(input, rate, 0, input.length, 3)!;
  expect(result.components.map(({ frequency }) => frequency)).toEqual([
    rate / 2,
    0,
  ]);
  expect(result.components[0].amplitude).toBeCloseTo(0.2, 6);
  expect(result.components[1].amplitude).toBeCloseTo(0.1, 6);
  const sum = sumComponents(input.length, result.components);
  expect(sum[0]).toBeCloseTo(-0.3, 6);
  expect(sum[1]).toBeCloseTo(0.1, 6);
});

it('ošetří ticho, krátké a neplatné nahrávky', () => {
  expect(decompose(new Float32Array(512), rate, 0, 512, 5)?.components).toEqual(
    [],
  );
  expect(decompose(Float32Array.of(0.1, 0.2), rate, 0, 512, 3)).toBeNull();
  expect(decompose(Float32Array.of(0, NaN, 0), rate, 0, 512, 3)).toBeNull();
  expect(decompose(new Float32Array(0), rate, 0, 512, 3)).toBeNull();
  expect(decompose(new Float32Array(512), 0, 0, 512, 3)).toBeNull();
  const short = Float32Array.from(
    { length: 512 },
    (_, frame) => 0.4 * Math.cos((2 * Math.PI * 880 * frame) / rate),
  );
  const result = decompose(short, rate, 0, 512, 5)!;
  expect(result.original.length).toBe(512);
  expect(result.components.map(({ frequency }) => frequency)).toEqual([880]);
});

it.each([10, 50, 100])(
  'analyzuje přesně výřez %i ms a při konci jej posune dovnitř',
  (ms) => {
    const sampleRate = 48000;
    const samples = Float32Array.from({ length: sampleRate }, (_, frame) =>
      Math.cos((2 * Math.PI * 750 * frame) / sampleRate),
    );
    const length = analysisFrames(samples.length, sampleRate, ms);
    const start = clampAnalysisStart(samples.length, samples.length, length);
    const result = decompose(samples, sampleRate, start, length, 3)!;
    expect(length).toBe(ms * 48);
    expect(start + length).toBe(samples.length);
    expect(result.original).toEqual(samples.subarray(start));
    expect(result.components[0].frequency).toBe(750);
    const size = Math.max(FFT_SIZE, 2 ** Math.ceil(Math.log2(length)));
    expect(result.components[0].amplitude).toBeCloseTo(length / (2 * size), 3);
    expect(analysisFrames(100, sampleRate, ms)).toBe(100);
    expect(clampAnalysisStart(-100, samples.length, length)).toBe(0);
  },
);

it('součet používá jen vybrané složky a prázdný výběr dává nulový signál', () => {
  const source = Float32Array.from(
    { length: FFT_SIZE },
    (_, frame) =>
      0.4 * Math.cos((2 * Math.PI * 440 * frame) / rate) -
      0.3 * Math.cos((2 * Math.PI * 880 * frame) / rate),
  );
  const { components } = decompose(source, rate, 0, source.length, 3)!;
  expect(components).toHaveLength(2);
  const [first, second] = components;
  expect(sumComponents(source.length, [second])).toEqual(second.waveform);
  expect(sumComponents(source.length, [])).toEqual(
    new Float32Array(source.length),
  );
  expect(sumComponents(source.length, [first, second])[0]).toBeCloseTo(0.05, 6);
});
