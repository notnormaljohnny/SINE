import { expect, it } from 'vitest';
import { decompose } from '../src/dsp/decomposition';
import { FFT_SIZE } from '../src/dsp/spectrum';
import {
  createSynthesis,
  synthesizePcm,
  SYNTHESIS_RATE,
} from '../src/dsp/synthesis';

const rate = 40960;
const component = { frequency: 220, amplitude: 0.2, phase: 0, enabled: true };

it('generuje sinusoidu se správnou periodou, amplitudou a fází', () => {
  const { sample } = createSynthesis([component]);
  expect(sample(0)).toBe(0);
  expect(sample(1 / 880)).toBeCloseTo(0.2);
  expect(sample(3 / 880)).toBeCloseTo(-0.2);
  expect(sample(1 / 220)).toBeCloseTo(0);
  expect(
    createSynthesis([{ ...component, phase: 90, amplitude: 0.3 }]).sample(0),
  ).toBeCloseTo(0.3);
});

it('sčítá více složek, respektuje vypnutí a vyloučí neplatné hodnoty', () => {
  const second = { ...component, frequency: 440, phase: 90 };
  const third = { ...component, frequency: 660, phase: -90, amplitude: 0.1 };
  const waves = createSynthesis([
    component,
    second,
    third,
    { ...component, enabled: false },
    { ...component, phase: NaN },
  ]);
  const t = 0.001;
  expect(waves.waves).toHaveLength(3);
  expect(waves.sample(t)).toBeCloseTo(
    0.2 * Math.sin(2 * Math.PI * 220 * t) +
      0.2 * Math.sin(2 * Math.PI * 440 * t + Math.PI / 2) +
      0.1 * Math.sin(2 * Math.PI * 660 * t - Math.PI / 2),
  );
  expect(createSynthesis([{ ...component, enabled: false }]).sample(t)).toBe(0);
});

it('vytvoří věrné PCM se společným limitem a náběhem i dozněním', () => {
  const synthesis = createSynthesis(
    Array.from({ length: 5 }, () => ({
      ...component,
      amplitude: 1,
      phase: 90,
    })),
  );
  const pcm = synthesizePcm(synthesis);
  expect(pcm).toMatchObject({
    duration: 2.5,
    sampleRate: SYNTHESIS_RATE,
    frameCount: 120000,
    channelCount: 1,
    source: 'synthesis',
  });
  expect(synthesis.scale).toBeCloseTo(0.16);
  const channel = pcm.channels[0];
  expect(Math.abs(channel[0])).toBe(0);
  expect(Math.abs(channel.at(-1)!)).toBe(0);
  expect(channel.every((value) => Math.abs(value) <= 0.800001)).toBe(true);
  for (const index of [1200, 1300, 48001])
    expect(channel[index]).toBeCloseTo(
      synthesis.sample(index / SYNTHESIS_RATE),
      6,
    );
  expect(channel[360]).toBeCloseTo(
    synthesis.sample(360 / SYNTHESIS_RATE) * 0.5,
    6,
  );
});

it('z FFT získá dvě frekvence, amplitudy a fáze vzhledem k začátku okna', () => {
  const offset = 37;
  const samples = Float32Array.from(
    { length: FFT_SIZE + 2 * offset },
    (_, i) =>
      0.5 * Math.cos((2 * Math.PI * 440 * (i - offset)) / rate + Math.PI / 3) +
      0.2 * Math.cos((2 * Math.PI * 880 * (i - offset)) / rate - Math.PI / 4),
  );
  const original = samples.slice();
  const result = decompose(samples, rate, samples.length / 2 / rate, 5)!;
  expect(result.startFrame).toBe(offset);
  expect(result.components.map(({ frequency }) => frequency)).toEqual([
    440, 880,
  ]);
  expect(result.components[0].amplitude).toBeCloseTo(0.5, 6);
  expect(result.components[0].phase).toBeCloseTo(Math.PI / 3, 6);
  expect(result.components[1].amplitude).toBeCloseTo(0.2, 6);
  expect(result.components[1].phase).toBeCloseTo(-Math.PI / 4, 6);
  // Only the center bin of each Hann lobe is kept. Its inverse term is half
  // the bin-aligned sinusoid, with the original phase and signed samples.
  for (const index of [0, 15, 54, 118, 513, FFT_SIZE - 1]) {
    expect(result.sum[index]).toBeCloseTo(original[offset + index] / 2, 6);
  }
  expect(samples).toEqual(original);
});

it('zachová znaménka DC a Nyquistovy složky bez zdvojení', () => {
  const input = Float32Array.from(
    { length: FFT_SIZE },
    (_, frame) => -0.2 - 0.4 * (-1) ** frame,
  );
  const result = decompose(input, rate, 0, 3)!;
  expect(result.components.map(({ frequency }) => frequency)).toEqual([
    rate / 2,
    0,
  ]);
  expect(result.components[0].amplitude).toBeCloseTo(0.4, 6);
  expect(result.components[1].amplitude).toBeCloseTo(0.2, 6);
  expect(result.sum[0]).toBeCloseTo(-0.3, 6);
  expect(result.sum[1]).toBeCloseTo(0.1, 6);
});

it('ošetří ticho, krátké a neplatné nahrávky', () => {
  expect(decompose(new Float32Array(512), rate, 0, 5)?.components).toEqual([]);
  expect(decompose(Float32Array.of(0.1, 0.2), rate, 0, 3)).toBeNull();
  expect(decompose(Float32Array.of(0, NaN, 0), rate, 0, 3)).toBeNull();
  expect(decompose(new Float32Array(0), rate, 0, 3)).toBeNull();
  expect(decompose(new Float32Array(512), 0, 0, 3)).toBeNull();
  const short = Float32Array.from(
    { length: 512 },
    (_, frame) => 0.4 * Math.cos((2 * Math.PI * 880 * frame) / rate),
  );
  const result = decompose(short, rate, 0, 5)!;
  expect(result.frameCount).toBe(512);
  expect(result.components.map(({ frequency }) => frequency)).toEqual([880]);
});
