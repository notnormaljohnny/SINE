export type Peak = { min: number; max: number };
export const WAVEFORM_BINS = 250;

// Each bin is tied to a fixed time interval on the five-second axis.
export function pcmPeaks(samples: Float32Array, totalFrames: number): Peak[] {
  const peaks: Peak[] = [];
  for (let bin = 0; bin < WAVEFORM_BINS; bin++) {
    const start = Math.floor((bin * totalFrames) / WAVEFORM_BINS);
    const end = Math.min(
      samples.length,
      Math.floor(((bin + 1) * totalFrames) / WAVEFORM_BINS),
    );
    if (start >= samples.length) break;
    if (end > start) peaks[bin] = samplePeak(samples.subarray(start, end));
  }
  return peaks;
}

export function samplePeak(samples: Float32Array): Peak {
  let min = Infinity;
  let max = -Infinity;
  for (const value of samples) {
    min = Math.min(value, min);
    max = Math.max(value, max);
  }
  return { min, max };
}

export function amplitudeScale(peaks: readonly (Peak | undefined)[]) {
  // Bound display gain so near-zero numerical noise remains near the baseline.
  return peaks.reduce(
    (scale, peak) =>
      peak ? Math.max(scale, Math.abs(peak.min), Math.abs(peak.max)) : scale,
    0.001,
  );
}
