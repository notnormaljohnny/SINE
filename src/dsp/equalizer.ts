export const EQ_LIMIT = 12;
export const EQ_MIN_DB = -24;
export const EQ_FILTERS = [
  { type: 'highpass', name: 'Ořez basů', min: 20, max: 2000, color: '#075a9c' },
  { type: 'peaking', name: 'Středy', min: 100, max: 8000, color: '#7043a8' },
  {
    type: 'lowpass',
    name: 'Ořez výšek',
    min: 500,
    max: 20000,
    color: '#176653',
  },
] as const;
export type Band = 0 | 1 | 2;
export const BANDS = [0, 1, 2] as const;
export type EqBand = { hz: number; on: boolean };
export type EqBands = [EqBand, EqBand, EqBand];
export type EqSettings = { enabled: boolean; bands: EqBands; gain: number };

function preset(
  name: string,
  hz: [number, number, number],
  active: boolean[],
  gain = 0,
) {
  return {
    name,
    settings: {
      enabled: active.some(Boolean),
      bands: [
        { hz: hz[0], on: active[0] },
        { hz: hz[1], on: active[1] },
        { hz: hz[2], on: active[2] },
      ] as EqBands,
      gain,
    },
  };
}

export const EQ_PRESETS = [
  preset('Původní zvuk', [80, 1000, 16000], [false, false, false]),
  preset('Pod vodou', [80, 1000, 800], [false, false, true]),
  preset('Vysílačka', [500, 1400, 2500], [true, true, true], 4),
  preset('Telefon', [300, 1000, 3400], [true, false, true]),
];
export const DEFAULT_EQ = EQ_PRESETS[0].settings;

export function bandLimits(band: Band, sampleRate: number) {
  const { min, max } = EQ_FILTERS[band];
  return { min, max: Math.min(max, Math.floor(sampleRate * 0.499)) };
}

export function eqGain(value: number) {
  return Math.max(-EQ_LIMIT, Math.min(EQ_LIMIT, Math.round(value * 10) / 10));
}

export function setBand(
  settings: EqSettings,
  band: Band,
  patch: Partial<EqBand>,
  sampleRate: number,
): EqSettings {
  const { min, max } = bandLimits(band, sampleRate);
  if (max < min) return settings;
  const bands: EqBands = [...settings.bands];
  bands[band] = { ...bands[band], ...patch };
  bands[band].hz = Math.max(min, Math.min(max, Math.round(bands[band].hz)));
  return { ...settings, bands };
}

export function availableBands(settings: EqSettings, sampleRate: number) {
  return BANDS.map((band) => {
    const { min, max } = bandLimits(band, sampleRate);
    return {
      hz: Math.max(min, Math.min(max, settings.bands[band].hz)),
      on:
        settings.enabled &&
        settings.bands[band].on &&
        max >= min &&
        (band !== 1 || settings.gain !== 0),
    };
  });
}

// Web Audio uses dB of resonance for the pass filters and linear Q for peaking.
export const PASS_Q_DB = 20 * Math.log10(Math.SQRT1_2);
type Biquad = readonly [number, number, number, number, number];

export function eqCoefficients(settings: EqSettings, sampleRate: number) {
  const bands = availableBands(settings, sampleRate);
  return BANDS.map((band): Biquad | null => {
    if (!bands[band].on) return null;
    const omega = (2 * Math.PI * bands[band].hz) / sampleRate;
    const c = Math.cos(omega);
    if (band === 1) {
      const alpha = Math.sin(omega) / 2;
      const a = 10 ** (settings.gain / 40);
      const a0 = 1 + alpha / a;
      return [
        (1 + alpha * a) / a0,
        (-2 * c) / a0,
        (1 - alpha * a) / a0,
        (-2 * c) / a0,
        (1 - alpha / a) / a0,
      ];
    }
    const alpha = Math.sin(omega) * Math.SQRT1_2;
    const a0 = 1 + alpha;
    const edge =
      band === 0 ? Math.cos(omega / 2) ** 2 : Math.sin(omega / 2) ** 2;
    return [
      edge / a0,
      ((band === 0 ? -2 : 2) * edge) / a0,
      edge / a0,
      (-2 * c) / a0,
      (1 - alpha) / a0,
    ];
  });
}

export function responseDb(
  filters: readonly (Biquad | null)[],
  hz: number,
  sampleRate: number,
) {
  const omega = (2 * Math.PI * hz) / sampleRate;
  const cos = Math.cos(omega);
  const sin = Math.sin(omega);
  const cos2 = Math.cos(2 * omega);
  const sin2 = Math.sin(2 * omega);
  let db = 0;
  for (const filter of filters) {
    if (!filter) continue;
    const [b0, b1, b2, a1, a2] = filter;
    const num = Math.hypot(b0 + b1 * cos + b2 * cos2, b1 * sin + b2 * sin2);
    const den = Math.hypot(1 + a1 * cos + a2 * cos2, a1 * sin + a2 * sin2);
    db += 20 * Math.log10(num / den);
  }
  return db;
}

export function outputGain(settings: EqSettings, sampleRate: number) {
  const mid = availableBands(settings, sampleRate)[1];
  return mid.on ? 10 ** (-Math.max(0, settings.gain) / 20) : 1;
}

// Exact pass-through at ordinary levels, soft knee toward full scale.
export const OUTPUT_KNEE = 0.875;
export const OUTPUT_LIMIT = 0.99;
export function limitSample(value: number) {
  const magnitude = Math.min(1, Math.abs(value));
  if (magnitude <= OUTPUT_KNEE) return value;
  const t = (magnitude - OUTPUT_KNEE) / (1 - OUTPUT_KNEE);
  return Math.sign(value) * (magnitude - (1 - OUTPUT_LIMIT) * t * t);
}

export function filterWindow(
  input: Float32Array,
  start: number,
  output: Float32Array,
  settings: EqSettings,
  rate: number,
) {
  const filters = eqCoefficients(settings, rate);
  if (filters.every((filter) => !filter)) {
    output.set(input.subarray(start, start + output.length));
    return;
  }
  const warmup = Math.max(0, start - Math.ceil(rate * 0.15));
  const window = input.slice(warmup, start + output.length);
  for (const filter of filters) {
    if (!filter) continue;
    const [b0, b1, b2, a1, a2] = filter;
    let d1 = 0;
    let d2 = 0;
    for (let i = 0; i < window.length; i++) {
      const x = window[i];
      const y = b0 * x + d1;
      d1 = b1 * x - a1 * y + d2;
      d2 = b2 * x - a2 * y;
      window[i] = y;
    }
  }
  const gain = outputGain(settings, rate);
  for (let i = 0; i < output.length; i++)
    output[i] = limitSample(window[start - warmup + i] * gain);
}
