import { expect, it } from 'vitest';
import {
  analyzeSpectrum,
  createSpectrumAnalyzer,
  FFT_SIZE,
} from '../src/dsp/spectrum';

function tone(frequency: number, sampleRate: number, amplitude = 1) {
  return Float32Array.from(
    { length: FFT_SIZE },
    (_, frame) =>
      amplitude * Math.sin((2 * Math.PI * frequency * frame) / sampleRate),
  );
}

function peak(amplitudes: Float64Array, start = 0, end = amplitudes.length) {
  let index = start;
  for (let bin = start + 1; bin < end; bin++) {
    if (amplitudes[bin] > amplitudes[index]) index = bin;
  }
  return index;
}

it.each([44100, 48000])(
  'najde tón 440 Hz v rámci rozteče FFT při %s Hz',
  (sampleRate) => {
    const spectrum = analyzeSpectrum(tone(440, sampleRate), sampleRate)!;
    expect(spectrum.binWidth).toBe(sampleRate / FFT_SIZE);
    expect(spectrum.amplitudes).toHaveLength(FFT_SIZE / 2 + 1);
    expect((spectrum.amplitudes.length - 1) * spectrum.binWidth).toBe(
      sampleRate / 2,
    );
    expect(
      Math.abs(peak(spectrum.amplitudes) * spectrum.binWidth - 440),
    ).toBeLessThan(spectrum.binWidth / 2);
  },
);

it('rozliší obě složky součtu 440 a 880 Hz a zachová jejich poměr', () => {
  const sampleRate = 40960;
  const high = tone(880, sampleRate, 0.25);
  const input = tone(440, sampleRate, 0.5).map(
    (value, frame) => value + high[frame],
  );
  const { amplitudes } = analyzeSpectrum(input, sampleRate)!;
  expect(peak(amplitudes, 40, 50)).toBe(44);
  expect(peak(amplitudes, 84, 94)).toBe(88);
  expect(amplitudes[44]).toBeCloseTo(0.5, 6);
  expect(amplitudes[88]).toBeCloseTo(0.25, 6);
});

it('použije Hannovo okno a kompenzuje jeho koherentní zisk', () => {
  const { amplitudes } = analyzeSpectrum(tone(440, 40960, 0.6), 40960)!;
  expect(amplitudes[44]).toBeCloseTo(0.6, 6);
  expect(amplitudes[43]).toBeCloseTo(0.3, 6);
  expect(amplitudes[45]).toBeCloseTo(0.3, 6);
  expect(amplitudes[46]).toBeCloseTo(0, 6);
});

it('nezdvojuje DC ani Nyquistovu složku', () => {
  const input = Float32Array.from(
    { length: FFT_SIZE },
    (_, frame) => 0.25 + 0.5 * (-1) ** frame,
  );
  const { amplitudes } = analyzeSpectrum(input, 48000)!;
  expect(amplitudes[0]).toBeCloseTo(0.25, 6);
  expect(amplitudes[FFT_SIZE / 2]).toBeCloseTo(0.5, 6);
});

it('analyzuje střed signálu bez změny uložených vzorků', () => {
  const input = new Float32Array(FFT_SIZE + 32).fill(1);
  input.set(tone(440, 40960, 0.5), 16);
  const original = input.slice();
  const spectrum = analyzeSpectrum(input, 40960)!;
  expect(spectrum).toMatchObject({ startFrame: 16, frameCount: FFT_SIZE });
  expect(peak(spectrum.amplitudes)).toBe(44);
  expect(input).toEqual(original);
});

it('zpracuje krátký vstup a ticho bez neplatných hodnot nebo falešných špiček', () => {
  for (const length of [1, 2, 45, FFT_SIZE]) {
    const spectrum = analyzeSpectrum(new Float32Array(length), 48000)!;
    expect(spectrum.frameCount).toBe(length);
    expect(spectrum.amplitudes.every((value) => value === 0)).toBe(true);
  }
  expect(analyzeSpectrum(Float32Array.of(0.5), 48000)?.amplitudes[0]).toBe(0.5);
});

it('odmítne prázdná a neplatná data', () => {
  expect(analyzeSpectrum(new Float32Array(), 48000)).toBeNull();
  expect(analyzeSpectrum(Float32Array.of(NaN), 48000)).toBeNull();
  expect(analyzeSpectrum(Float32Array.of(Infinity), 48000)).toBeNull();
  for (const rate of [0, -1, Infinity, NaN, Number.MIN_VALUE]) {
    expect(analyzeSpectrum(Float32Array.of(1), rate)).toBeNull();
  }
});

it('sleduje polohu v nahrávce a používá stejnou pracovní paměť', () => {
  const sampleRate = 40960;
  const samples = new Float32Array(FFT_SIZE * 4);
  samples.set(tone(440, sampleRate));
  samples.set(tone(440, sampleRate), FFT_SIZE);
  samples.set(tone(880, sampleRate), FFT_SIZE * 2);
  samples.set(tone(880, sampleRate), FFT_SIZE * 3);
  const original = samples.slice();
  const analyzer = createSpectrumAnalyzer(samples, sampleRate)!;
  const first = analyzer.atFrame(FFT_SIZE)!;
  expect(first.startFrame).toBe(FFT_SIZE / 2);
  expect(peak(first.amplitudes)).toBe(44);
  const second = analyzer.atFrame(FFT_SIZE * 3)!;
  expect(second).toBe(first);
  expect(second.startFrame).toBe(FFT_SIZE * 2.5);
  expect(peak(second.amplitudes)).toBe(88);
  expect(analyzer.atFrame(0)?.startFrame).toBe(0);
  expect(analyzer.atFrame(samples.length)?.startFrame).toBe(
    samples.length - FFT_SIZE,
  );
  expect(samples).toEqual(original);
});
