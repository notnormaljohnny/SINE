export type Peak = { min: number; max: number };
export const WAVEFORM_BINS = 250;

// A column covers a fixed interval on the five-second sample axis.
export function createPcmEnvelope(totalFrames: number, columns: number) {
  const minimum = new Float32Array(columns).fill(Infinity);
  const maximum = new Float32Array(columns).fill(-Infinity);
  let frameCount = 0;
  let filled = 0;
  let scale = 0.001;

  return {
    minimum,
    maximum,
    get filled() {
      return filled;
    },
    get scale() {
      return scale;
    },
    append(samples: Float32Array, available: number) {
      for (; frameCount < available; frameCount++) {
        const column = Math.floor((frameCount * columns) / totalFrames);
        const value = samples[frameCount];
        minimum[column] = Math.min(minimum[column], value);
        maximum[column] = Math.max(maximum[column], value);
        scale = Math.max(scale, Math.abs(value));
        filled = column + 1;
      }
    },
  };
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
