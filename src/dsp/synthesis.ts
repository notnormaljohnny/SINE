import { monoPcm } from './pcm';

export interface SineComponent {
  frequency: number;
  amplitude: number;
  phase: number;
  enabled: boolean;
}

export const SYNTHESIS_RATE = 48000;
const PEAK_BUDGET = 0.8;
const PLAY_SECONDS = 2.5;
const FADE_SECONDS = 0.015;

function activeSines(components: readonly SineComponent[]) {
  return components.filter(
    ({ enabled, frequency, amplitude, phase }) =>
      enabled &&
      Number.isFinite(frequency) &&
      frequency > 0 &&
      frequency < SYNTHESIS_RATE / 2 &&
      Number.isFinite(amplitude) &&
      amplitude > 0 &&
      amplitude <= 1 &&
      Number.isFinite(phase),
  );
}

export function beatEnvelope(components: readonly SineComponent[]) {
  const active = activeSines(components);
  if (active.length !== 2) return null;
  const [first, second] = active;
  const difference = second.frequency - first.frequency;
  const frequency = Math.abs(difference);
  // Limit the display to slow pulsations of two nearby tones.
  if (
    frequency === 0 ||
    frequency > Math.min(20, Math.min(first.frequency, second.frequency) / 10)
  )
    return null;
  const initialPhase = ((second.phase - first.phase) * Math.PI) / 180;
  const amplitude = (time: number) => {
    const relativePhase = 2 * Math.PI * difference * time + initialPhase;
    return Math.hypot(
      first.amplitude + second.amplitude * Math.cos(relativePhase),
      second.amplitude * Math.sin(relativePhase),
    );
  };
  return { frequency, amplitude };
}

export function createSynthesis(components: readonly SineComponent[]) {
  const active = activeSines(components);
  const budget = active.reduce(
    (sum, component) => sum + component.amplitude,
    0,
  );
  const scale = budget > PEAK_BUDGET ? PEAK_BUDGET / budget : 1;
  const waves = active.map(({ frequency, amplitude, phase }) => {
    const angularFrequency = 2 * Math.PI * frequency;
    const phaseRadians = ((phase % 360) * Math.PI) / 180;
    return (time: number) =>
      amplitude * Math.sin(angularFrequency * time + phaseRadians);
  });
  const signal = (time: number) =>
    waves.reduce((sum, wave) => sum + wave(time), 0);
  const sample = (time: number) => scale * signal(time);
  return { waves, signal, sample, scale };
}

export function synthesizePcm(synthesis: ReturnType<typeof createSynthesis>) {
  const frameCount = Math.round(SYNTHESIS_RATE * PLAY_SECONDS);
  const fadeFrames = SYNTHESIS_RATE * FADE_SECONDS;
  const samples = Float32Array.from(
    { length: frameCount },
    (_, frame) =>
      synthesis.sample(frame / SYNTHESIS_RATE) *
      Math.min(1, frame / fadeFrames, (frameCount - 1 - frame) / fadeFrames),
  );
  return monoPcm(samples, SYNTHESIS_RATE, 'synthesis');
}
