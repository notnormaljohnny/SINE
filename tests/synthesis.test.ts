import { expect, it } from 'vitest';
import {
  createSynthesis,
  synthesizePcm,
  SYNTHESIS_RATE,
} from '../src/dsp/synthesis';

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
