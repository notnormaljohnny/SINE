import { expect, it } from 'vitest';
import {
  equalize,
  recordingSpectrum,
  type EqGains,
} from '../src/dsp/equalizer';
import { monoPcm } from '../src/dsp/pcm';

const rate = 48000;

function tone(hz: number, amplitude = 0.1) {
  return Float32Array.from(
    { length: rate / 4 },
    (_, frame) => amplitude * Math.sin((2 * Math.PI * hz * frame) / rate),
  );
}

function rms(samples: Float32Array) {
  const steady = samples.subarray(rate / 8);
  return Math.sqrt(
    steady.reduce((sum, value) => sum + value ** 2, 0) / steady.length,
  );
}

it.each<[number, EqGains, number]>([
  [50, [12, 0, 0], 12],
  [1000, [0, -6, 0], -6],
  [10000, [0, 0, 12], 12],
  [10000, [12, 0, 0], 0],
  [50, [0, 0, 12], 0],
])('filtruje tón %d Hz podle nastavení pásma %j', (hz, gains, expectedDb) => {
  const samples = tone(hz);
  const original = samples.slice();
  const result = equalize(monoPcm(samples, rate), gains);
  expect(
    20 * Math.log10(rms(result.pcm.channels[0]) / rms(samples)),
  ).toBeCloseTo(expectedDb, 0);
  expect(samples).toEqual(original);
  expect(result.pcm.frameCount).toBe(samples.length);
  expect(result.pcm.sampleRate).toBe(rate);
});

it('chrání proti přebuzení společným zeslabením a zachová ticho i neutrální signál', () => {
  const input = monoPcm(tone(1000, 0.9), rate);
  expect(equalize(input, [0, 0, 0]).pcm).toBe(input);
  const adjusted = equalize(input, [0, 12, 0]);
  const quiet = equalize(monoPcm(tone(1000), rate), [0, 12, 0]);
  expect(adjusted.outputGain).toBeLessThan(1);
  expect(
    adjusted.pcm.channels[0].reduce(
      (peak, sample) => Math.max(peak, Math.abs(sample)),
      0,
    ),
  ).toBeCloseTo(0.98);
  expect(adjusted.pcm.channels[0][8000]).toBeCloseTo(
    9 * quiet.pcm.channels[0][8000] * adjusted.outputGain,
    6,
  );
  const silence = equalize(monoPcm(new Float32Array(2), rate), [12, 12, 12]);
  expect(silence.outputGain).toBe(1);
  expect(
    recordingSpectrum(silence.pcm)?.amplitudes.every((value) => value === 0),
  ).toBe(true);
});

it('měří filtrovaný signál z celé nahrávky včetně závěru', () => {
  const samples = new Float32Array(rate / 2);
  samples.set(tone(1000), rate / 4);
  const original = monoPcm(samples, rate);
  const filtered = equalize(original, [0, -6, 0]).pcm;
  const before = recordingSpectrum(original)!;
  const after = recordingSpectrum(filtered)!;
  const bin = Math.round(1000 / before.binWidth);
  expect(before.amplitudes[bin]).toBeGreaterThan(0.05);
  expect(
    20 * Math.log10(after.amplitudes[bin] / before.amplitudes[bin]),
  ).toBeCloseTo(-6, 1);
});
