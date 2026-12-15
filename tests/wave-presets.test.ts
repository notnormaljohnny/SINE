import { expect, it } from 'vitest';
import {
  beatEnvelope,
  createSynthesis,
  synthesizePcm,
} from '../src/dsp/synthesis';
import { wavePresets } from '../src/features/education/wavePresets';

it('má šest stabilně identifikovaných předvoleb v mezích ovladačů', () => {
  expect(wavePresets.map(({ id }) => id)).toEqual([
    'pure-tone',
    'constructive-interference',
    'destructive-interference',
    'beats',
    'harmonics',
    'square-wave-approximation',
  ]);
  for (const { components, explanation, experiment } of wavePresets) {
    expect(components.length).toBeGreaterThanOrEqual(1);
    expect(components.length).toBeLessThanOrEqual(5);
    expect(explanation.length).toBeGreaterThan(0);
    expect(experiment.length).toBeGreaterThan(0);
    for (const { frequency, amplitude, phase, enabled } of components) {
      expect(
        Number.isInteger(frequency) && frequency >= 20 && frequency <= 2000,
      ).toBe(true);
      expect(amplitude > 0 && amplitude <= 1).toBe(true);
      expect(Number.isInteger(phase) && Math.abs(phase) <= 180).toBe(true);
      expect(enabled).toBe(true);
    }
  }
});

it('zdvojnásobí soufázový tón a opačná fáze jej zruší s numerickou přesností', () => {
  const pure = createSynthesis(wavePresets[0].components);
  const added = createSynthesis(wavePresets[1].components);
  const removed = createSynthesis(wavePresets[2].components);
  for (let frame = 0; frame < 440; frame++) {
    const time = frame / 48000;
    expect(added.signal(time)).toBeCloseTo(2 * pure.signal(time), 12);
    expect(removed.signal(time)).toBeCloseTo(0, 12);
  }
  expect(added.signal(1 / 1760)).toBeCloseTo(0.8, 12);
  const [first, second] = wavePresets[2].components;
  expect(second.phase - first.phase).toBe(180);
  expect(
    createSynthesis([first, { ...second, phase: 90 }]).signal(0),
  ).toBeCloseTo(0.4);
  expect(
    createSynthesis([first, { ...second, amplitude: 0.1 }]).signal(1 / 1760),
  ).toBeCloseTo(0.3);
});

it('počítá obálku rázů včetně rozdílu amplitud a fází a nepoužije ji mimo dvě blízké složky', () => {
  const preset = wavePresets[3];
  expect(preset.timeView).toBe('long');
  const [first, second] = preset.components;
  const beats = beatEnvelope(preset.components)!;
  expect(beats.frequency).toBe(4);
  for (const time of [0, 0.25, 0.5, 0.75, 1]) {
    expect(beats.amplitude(time)).toBeCloseTo(0.8, 10);
    expect(beats.amplitude(time + 0.125)).toBeCloseTo(0, 10);
  }
  for (const [frequency, rate] of [
    [442, 2],
    [448, 8],
  ])
    expect(beatEnvelope([first, { ...second, frequency }])?.frequency).toBe(
      rate,
    );
  const shifted = beatEnvelope([
    first,
    { ...second, amplitude: 0.2, phase: 180 },
  ])!;
  expect(shifted.amplitude(0)).toBeCloseTo(0.2);
  expect(shifted.amplitude(0.125)).toBeCloseTo(0.6);
  expect(beatEnvelope([first, { ...second, enabled: false }])).toBeNull();
  expect(beatEnvelope([...preset.components, first])).toBeNull();
  expect(beatEnvelope(wavePresets[4].components)).toBeNull();
});

it('zachovává harmonické poměry, skutečný součet bez ořezu a ochranu pouze při poslechu', () => {
  for (const [preset, fundamental, multiples] of [
    [wavePresets[4], 220, [1, 2, 3, 4]],
    [wavePresets[5], 200, [1, 3, 5, 7, 9]],
  ] as const) {
    expect(
      preset.components.map(({ frequency }) => frequency / fundamental),
    ).toEqual(multiples);
    expect(preset.components.map(({ amplitude }) => amplitude)).toEqual(
      multiples.map((multiple) => 0.4 / multiple),
    );
    const time = 0.00052;
    const complete = createSynthesis(preset.components);
    const expected = multiples.reduce(
      (sum, multiple) =>
        sum +
        (0.4 / multiple) *
          Math.sin(2 * Math.PI * fundamental * multiple * time),
      0,
    );
    expect(complete.signal(time)).toBeCloseTo(expected, 12);
    const first = createSynthesis(
      preset.components.map((component, index) => ({
        ...component,
        enabled: index === 0,
      })),
    );
    expect(first.signal(time)).not.toBeCloseTo(complete.signal(time));
    for (let length = 2; length <= preset.components.length; length++) {
      const partial = createSynthesis(preset.components.slice(0, length));
      expect(
        partial.signal(time) -
          createSynthesis(preset.components.slice(0, length - 1)).signal(time),
      ).toBeCloseTo(complete.waves[length - 1](time), 12);
    }
    const pcm = synthesizePcm(complete).channels[0];
    expect(pcm[4800]).toBeCloseTo(complete.scale * complete.signal(0.1));
    expect(pcm.every((value) => Math.abs(value) <= 0.800001)).toBe(true);
  }
  const square = createSynthesis(wavePresets[5].components);
  expect(square.signal(0.00025)).toBeGreaterThan((0.4 * Math.PI) / 4);
});
