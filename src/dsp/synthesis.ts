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

export function createSynthesis(components: readonly SineComponent[]) {
  const active = components.filter(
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
  const budget = active.reduce(
    (sum, component) => sum + component.amplitude,
    0,
  );
  const scale = budget > PEAK_BUDGET ? PEAK_BUDGET / budget : 1;
  const waves = active.map(({ frequency, amplitude, phase }) => {
    const angularFrequency = 2 * Math.PI * frequency;
    const phaseRadians = ((phase % 360) * Math.PI) / 180;
    return (time: number) =>
      scale * amplitude * Math.sin(angularFrequency * time + phaseRadians);
  });
  const sample = (time: number) =>
    waves.reduce((sum, wave) => sum + wave(time), 0);
  return { waves, sample, scale };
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
