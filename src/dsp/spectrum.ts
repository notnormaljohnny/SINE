import FFT from 'fft.js';

export const FFT_SIZE = 4096;

export function createSpectrumAnalyzer(
  samples: Float32Array,
  sampleRate: number,
) {
  const binWidth = sampleRate / FFT_SIZE;
  if (!samples.length || !Number.isFinite(sampleRate) || binWidth <= 0)
    return null;

  const frameCount = Math.min(samples.length, FFT_SIZE);
  const window = new Float64Array(frameCount);
  let windowSum = 0;
  for (let frame = 0; frame < frameCount; frame++) {
    // One or two real samples do not provide a meaningful Hann taper.
    const weight =
      frameCount <= 2
        ? 1
        : 0.5 - 0.5 * Math.cos((2 * Math.PI * frame) / frameCount);
    window[frame] = weight;
    windowSum += weight;
  }

  const fft = new FFT(FFT_SIZE);
  const input = new Float64Array(FFT_SIZE);
  const coefficients = new Float64Array(FFT_SIZE * 2);
  const nyquistBin = FFT_SIZE / 2;
  const amplitudes = new Float64Array(nyquistBin + 1);
  // Interleaved complex coefficients of the windowed, zero-padded input.
  const result = {
    startFrame: -1,
    frameCount,
    binWidth,
    amplitudes,
    coefficients,
  };

  // Each call returns a view into the same reusable result. Only the selected
  // window is read, and a repeated window can reuse its previous transform.
  function atFrame(centerFrame: number) {
    if (!Number.isFinite(centerFrame)) return null;
    const startFrame = Math.max(
      0,
      Math.min(
        samples.length - frameCount,
        Math.floor(centerFrame - frameCount / 2),
      ),
    );
    if (startFrame === result.startFrame) return result;
    for (let frame = 0; frame < frameCount; frame++) {
      const sample = samples[startFrame + frame];
      if (!Number.isFinite(sample)) return null;
      input[frame] = sample * window[frame];
    }
    fft.realTransform(coefficients, input);
    for (let bin = 0; bin <= nyquistBin; bin++) {
      const factor = bin === 0 || bin === nyquistBin ? 1 : 2;
      amplitudes[bin] =
        (factor *
          Math.hypot(coefficients[bin * 2], coefficients[bin * 2 + 1])) /
        windowSum;
    }
    result.startFrame = startFrame;
    return result;
  }

  return { atFrame, frameCount, binWidth };
}

export function analyzeSpectrum(samples: Float32Array, sampleRate: number) {
  return (
    createSpectrumAnalyzer(samples, sampleRate)?.atFrame(samples.length / 2) ??
    null
  );
}
