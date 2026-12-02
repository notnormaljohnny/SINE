import { createSpectrumAnalyzer, FFT_SIZE } from './spectrum';

export function decompose(
  samples: Float32Array,
  sampleRate: number,
  seconds: number,
  limit: 3 | 4 | 5,
) {
  const spectrum = createSpectrumAnalyzer(samples, sampleRate)?.atFrame(
    seconds * sampleRate,
  );
  if (!spectrum || spectrum.frameCount < 3) return null;
  const { amplitudes, coefficients, binWidth, frameCount, startFrame } =
    spectrum;
  const last = amplitudes.length - 1;
  const candidates: number[] = [];
  // Compare complex magnitudes for peak shape. Single-sided display scaling
  // would otherwise make a neighboring Hann bin appear as high as DC/Nyquist.
  const height = (bin: number) =>
    (amplitudes[bin] ?? 0) * (bin === 0 || bin === last ? 2 : 1);
  for (let bin = 0; bin <= last; bin++) {
    if (height(bin) > height(bin - 1) && height(bin) >= height(bin + 1))
      candidates.push(bin);
  }
  candidates.sort((a, b) => amplitudes[b] - amplitudes[a]);

  // A Hann main lobe spans about two bins on either side of its center.
  const separation = Math.ceil((2 * FFT_SIZE) / frameCount);
  const bins: number[] = [];
  for (const bin of candidates) {
    if (
      bins.length === limit ||
      amplitudes[bin] < amplitudes[candidates[0]] * 0.05
    )
      break;
    if (bins.every((other) => Math.abs(bin - other) >= separation))
      bins.push(bin);
  }

  const sum = new Float32Array(frameCount);
  const components = bins.map((bin) => {
    const real = coefficients[2 * bin];
    const imaginary = coefficients[2 * bin + 1];
    const phase = Math.atan2(imaginary, real);
    const waveform = new Float32Array(frameCount);
    const single = bin === 0 || bin === last;
    for (let frame = 0; frame < frameCount; frame++) {
      // The inverse contribution uses FFT normalization, not Hann gain correction.
      const angle = (2 * Math.PI * bin * frame) / FFT_SIZE;
      const value = single
        ? (bin === 0 || frame % 2 === 0 ? real : -real) / FFT_SIZE
        : (2 * (real * Math.cos(angle) - imaginary * Math.sin(angle))) /
          FFT_SIZE;
      waveform[frame] = value;
      sum[frame] += waveform[frame];
    }
    return {
      frequency: bin * binWidth,
      amplitude: amplitudes[bin],
      phase,
      waveform,
    };
  });

  return {
    startFrame,
    frameCount,
    original: samples.subarray(startFrame, startFrame + frameCount),
    sum,
    components,
  };
}
