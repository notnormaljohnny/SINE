import { monoPcm, type PcmSignal } from './pcm';
import { createSpectrumAnalyzer, FFT_SIZE } from './spectrum';

export const EQ_LIMIT = 12;
export const EQ_BANDS = [
  { name: 'Basy', hz: 250, description: 'Dunění a hloubka hlasu.' },
  {
    name: 'Středy',
    hz: 1000,
    description: 'Srozumitelnost řeči a tóny nástrojů.',
  },
  { name: 'Výšky', hz: 3000, description: 'Sykavky a jemné detaily zvuku.' },
] as const;

export type EqGains = [number, number, number];

export const EQ_PRESETS: ReadonlyArray<{
  name: string;
  gains: EqGains;
}> = [
  { name: 'Původní zvuk', gains: [0, 0, 0] },
  { name: 'Pod vodou', gains: [3, -3, -12] },
  { name: 'Vysílačka', gains: [-12, 8, -10] },
  { name: 'Telefon', gains: [-10, 4, -12] },
];

function coefficients(band: number, omega: number, gain: number) {
  // Audio EQ Cookbook: peaking EQ with Q = 0.7, shelves with slope S = 1.
  const a = 10 ** (gain / 40);
  const c = Math.cos(omega);
  if (band === 1) {
    const alpha = Math.sin(omega) / (2 * 0.7);
    return [
      1 + alpha * a,
      -2 * c,
      1 - alpha * a,
      1 + alpha / a,
      -2 * c,
      1 - alpha / a,
    ];
  }
  const edge = (a + 1) * c;
  const tilt = (a - 1) * c;
  const beta = Math.sqrt(2 * a) * Math.sin(omega);
  if (band === 0)
    return [
      a * (a + 1 - tilt + beta),
      2 * a * (a - 1 - edge),
      a * (a + 1 - tilt - beta),
      a + 1 + tilt + beta,
      -2 * (a - 1 + edge),
      a + 1 + tilt - beta,
    ];
  return [
    a * (a + 1 + tilt + beta),
    -2 * a * (a - 1 + edge),
    a * (a + 1 + tilt - beta),
    a + 1 - tilt + beta,
    2 * (a - 1 - edge),
    a + 1 - tilt - beta,
  ];
}

export function equalize(pcm: PcmSignal, gains: EqGains) {
  if (gains.every((gain) => gain === 0)) return { pcm, outputGain: 1 };

  const samples = pcm.channels[0].slice();
  EQ_BANDS.forEach(({ hz }, band) => {
    const gain = gains[band];
    // Skip bands above Nyquist instead of moving their advertised frequency.
    if (!gain || hz >= pcm.sampleRate / 2) return;
    const omega = (2 * Math.PI * hz) / pcm.sampleRate;
    const [b0, b1, b2, a0, a1, a2] = coefficients(band, omega, gain);
    const feed0 = b0 / a0;
    const feed1 = b1 / a0;
    const feed2 = b2 / a0;
    const feedback1 = a1 / a0;
    const feedback2 = a2 / a0;
    let delay1 = 0;
    let delay2 = 0;
    for (let frame = 0; frame < samples.length; frame++) {
      const input = samples[frame];
      const output = feed0 * input + delay1;
      delay1 = feed1 * input - feedback1 * output + delay2;
      delay2 = feed2 * input - feedback2 * output;
      samples[frame] = output;
    }
  });

  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  const outputGain = peak > 1 ? 0.98 / peak : 1;
  if (outputGain < 1) {
    for (let frame = 0; frame < samples.length; frame++)
      samples[frame] *= outputGain;
  }
  return { pcm: monoPcm(samples, pcm.sampleRate, pcm.source), outputGain };
}

export function recordingSpectrum(pcm: PcmSignal) {
  const analyzer = createSpectrumAnalyzer(pcm.channels[0], pcm.sampleRate);
  if (!analyzer) return null;
  const { frameCount, binWidth } = analyzer;
  // Evenly place complete windows across the recording, including the tail.
  const lastStart = pcm.frameCount - frameCount;
  const windows = 1 + Math.ceil(lastStart / frameCount);
  const amplitudes = new Float64Array(FFT_SIZE / 2 + 1);
  for (let index = 0; index < windows; index++) {
    const start = windows === 1 ? 0 : (index * lastStart) / (windows - 1);
    const result = analyzer.atFrame(start + frameCount / 2);
    if (!result) return null;
    result.amplitudes.forEach((value, bin) => {
      amplitudes[bin] += value * value;
    });
  }
  amplitudes.forEach((sum, bin) => {
    amplitudes[bin] = Math.sqrt(sum / windows);
  });
  return { amplitudes, binWidth };
}
