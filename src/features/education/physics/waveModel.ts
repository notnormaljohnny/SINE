export const MEDIA = {
  air: { label: 'Vzduch', speed: 343 },
  water: { label: 'Voda', speed: 1480 },
  steel: { label: 'Ocel', speed: 5960 },
  vacuum: { label: 'Vakuum', speed: null },
} as const;

export type Medium = keyof typeof MEDIA;
export const MIN_HZ = 20;
export const MAX_HZ = 2000;
export const PARTICLE_INTERVALS = 60;

// Ten particle intervals per wavelength are needed to see the compression.
const MAX_VISIBLE_WAVES = PARTICLE_INTERVALS / 10;
const TAU = 2 * Math.PI;

export function createWave(medium: Medium, frequency: number, percent: number) {
  const hz = Math.max(MIN_HZ, Math.min(MAX_HZ, frequency));
  const amplitude = Math.max(0, Math.min(100, percent)) / 100;
  const speed = MEDIA[medium].speed;
  return {
    hz,
    amplitude,
    period: 1 / hz,
    speed,
    wavelength: speed === null ? null : speed / hz,
  };
}

export type Wave = ReturnType<typeof createWave>;

export function waveView(
  wave: Wave,
  fixed: number | null,
  vacuumExtent: number,
) {
  const extent =
    fixed ?? (wave.wavelength === null ? vacuumExtent : 3 * wave.wavelength);
  return {
    extent,
    resolved:
      wave.wavelength !== null && extent / wave.wavelength <= MAX_VISIBLE_WAVES,
  };
}

export function clampProbe(position: number, extent: number) {
  return Math.max(0, Math.min(extent, position));
}

/** The one phase convention used for the source, particles and both plots. */
export function sampleWave(
  wave: Wave,
  x: number,
  time: number,
  displacementLimit = 1,
) {
  if (wave.wavelength === null) return null;
  const phase = TAU * (time * wave.hz - x / wave.wavelength);
  return {
    displacement: wave.amplitude * displacementLimit * Math.sin(phase),
    compression: wave.amplitude * Math.cos(phase),
  };
}

export function displacementLimit(wavelength: number, spacing: number) {
  // Adjacent particles are at least 40% of their equilibrium spacing apart.
  return Math.min(0.3 * spacing, wavelength / (4 * TAU));
}

export function advancePhase(
  phase: number,
  elapsedMs: number,
  hz: number,
  slowdown: number,
) {
  return (phase + (elapsedMs * hz) / (1000 * slowdown)) % 1;
}
