import FFT from 'fft.js';

export const FFT_SIZE = 4096;

export function analyzeSpectrum(samples: Float32Array, sampleRate: number) {
  if (!samples.length || !Number.isFinite(sampleRate) || sampleRate <= 0)
    return null;

  const binWidth = sampleRate / FFT_SIZE;
  if (binWidth === 0) return null;

  const frameCount = Math.min(samples.length, FFT_SIZE);
  const startFrame = Math.floor((samples.length - frameCount) / 2);
  const input = new Float64Array(FFT_SIZE);
  let windowSum = 0;

  for (let frame = 0; frame < frameCount; frame++) {
    const sample = samples[startFrame + frame];
    if (!Number.isFinite(sample)) return null;
    // A one- or two-sample segment is too short for a meaningful taper.
    const weight =
      frameCount <= 2
        ? 1
        : 0.5 - 0.5 * Math.cos((2 * Math.PI * frame) / frameCount);
    input[frame] = weight * sample;
    windowSum += weight;
  }

  const fft = new FFT(FFT_SIZE);
  const coefficients = new Float64Array(FFT_SIZE * 2);
  fft.realTransform(coefficients, input);

  const nyquistBin = FFT_SIZE / 2;
  const amplitudes = new Float64Array(nyquistBin + 1);
  for (let bin = 0; bin <= nyquistBin; bin++) {
    const factor = bin === 0 || bin === nyquistBin ? 1 : 2;
    amplitudes[bin] =
      (factor * Math.hypot(coefficients[bin * 2], coefficients[bin * 2 + 1])) /
      windowSum;
  }

  return {
    startFrame,
    frameCount,
    binWidth,
    amplitudes,
  };
}
