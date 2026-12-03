import { createSpectrumAnalyzer, FFT_SIZE } from './spectrum';

export function analysisFrames(
  total: number,
  sampleRate: number,
  durationMs: number,
) {
  return Math.min(
    total,
    Math.max(1, Math.round((sampleRate * durationMs) / 1000)),
  );
}

export function clampAnalysisStart(
  start: number,
  total: number,
  length: number,
) {
  return Math.max(0, Math.min(total - length, Math.round(start)));
}

export function decompose(
  samples: Float32Array,
  sampleRate: number,
  startFrame: number,
  frameCount: number,
  limit: 3 | 4 | 5,
) {
  const original = samples.subarray(startFrame, startFrame + frameCount);
  if (original.length < 3) return null;
  const size = Math.max(FFT_SIZE, 2 ** Math.ceil(Math.log2(original.length)));
  const spectrum = createSpectrumAnalyzer(original, sampleRate, size)?.atFrame(
    original.length / 2,
  );
  if (!spectrum) return null;
  const { amplitudes, coefficients, binWidth } = spectrum;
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
  const separation = Math.ceil((2 * size) / original.length);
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

  const components = bins.map((bin) => {
    const real = coefficients[2 * bin];
    const imaginary = coefficients[2 * bin + 1];
    const phase = Math.atan2(imaginary, real);
    // Invert the selected bins of the windowed signal without correcting Hann gain.
    const amplitude =
      (Math.hypot(real, imaginary) * (bin === 0 || bin === last ? 1 : 2)) /
      size;
    const waveform = Float32Array.from(
      original,
      (_, frame) =>
        amplitude * Math.cos((2 * Math.PI * bin * frame) / size + phase),
    );
    return {
      frequency: bin * binWidth,
      amplitude,
      phase,
      waveform,
    };
  });

  return { original, components };
}

export function sumComponents(
  frameCount: number,
  components: readonly { waveform: Float32Array }[],
) {
  const sum = new Float32Array(frameCount);
  for (const { waveform } of components) {
    for (let frame = 0; frame < frameCount; frame++)
      sum[frame] += waveform[frame];
  }
  return sum;
}
