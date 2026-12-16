export const MEDIA = {
  air: { label: 'Vzduch', speed: 343 },
  water: { label: 'Voda', speed: 1480 },
  steel: { label: 'Ocel', speed: 5960 },
  vacuum: { label: 'Vakuum', speed: null },
} as const;

export type Medium = keyof typeof MEDIA;
export const MIN_HZ = 20;
export const MAX_HZ = 500;
export const DEFAULT_HZ = 200;
export const MAX_STRAIN = 0.1;
export const TAU = 2 * Math.PI;

export function createWave(medium: Medium, frequency: number, percent: number) {
  const hz = Math.max(MIN_HZ, Math.min(MAX_HZ, frequency));
  const amplitude = Math.max(0, Math.min(100, percent)) / 100;
  const speed = MEDIA[medium].speed;
  const wavelength = speed === null ? null : speed / hz;
  return {
    hz,
    amplitude,
    period: 1 / hz,
    speed,
    wavelength,
    extent: wavelength === null ? null : 3 * wavelength,
  };
}

export type Wave = ReturnType<typeof createWave>;

export function compareWavelengths(wave: Wave) {
  if (wave.speed === null || wave.wavelength === null) return null;
  const reference = wave.speed / DEFAULT_HZ;
  const current = wave.wavelength;
  return { reference, current, extent: Math.max(reference, current) };
}

export function clampProbe(position: number, extent: number) {
  return Math.max(0, Math.min(extent, position));
}

/** The one phase convention used for the source, particles and both plots. */
export function sampleWave(wave: Wave, x: number, time: number) {
  if (wave.wavelength === null) return null;
  const phase = TAU * (time * wave.hz - x / wave.wavelength);
  return {
    displacement:
      ((wave.amplitude * MAX_STRAIN * wave.wavelength) / TAU) * Math.sin(phase),
    compression: wave.amplitude * Math.cos(phase),
  };
}

export function advancePhase(
  phase: number,
  elapsedMs: number,
  hz: number,
  slowdown: number,
) {
  return (phase + (elapsedMs * hz) / (1000 * slowdown)) % 1;
}
