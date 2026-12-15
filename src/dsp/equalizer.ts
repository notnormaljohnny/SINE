export const EQ_LIMIT = 12;
export const EQ_FILTERS = [
  {
    type: 'lowshelf',
    name: 'Basy',
    min: 20,
    max: 12000,
    minGain: -48,
    color: '#075a9c',
  },
  {
    type: 'peaking',
    name: 'Středy',
    min: 100,
    max: 8000,
    minGain: -12,
    color: '#7043a8',
  },
  {
    type: 'highshelf',
    name: 'Výšky',
    min: 100,
    max: 20000,
    minGain: -48,
    color: '#176653',
  },
] as const;
export type Band = 0 | 1 | 2;
export const BANDS = [0, 1, 2] as const;
export type EqBand = { hz: number; on: boolean; gain: number };
export type EqBands = [EqBand, EqBand, EqBand];
export type EqSettings = { enabled: boolean; bands: EqBands };

function preset(name: string, bands: EqBands) {
  return { name, settings: { enabled: bands.some(({ on }) => on), bands } };
}

export const EQ_PRESETS = [
  preset('Původní zvuk', [
    { hz: 250, on: false, gain: 0 },
    { hz: 1000, on: false, gain: 0 },
    { hz: 4000, on: false, gain: 0 },
  ]),
  preset('Pod vodou', [
    { hz: 250, on: false, gain: 0 },
    { hz: 1000, on: false, gain: 0 },
    { hz: 800, on: true, gain: -32 },
  ]),
  preset('Vysílačka', [
    { hz: 500, on: true, gain: -30 },
    { hz: 1400, on: true, gain: 4 },
    { hz: 2500, on: true, gain: -30 },
  ]),
  preset('Telefon', [
    { hz: 300, on: true, gain: -24 },
    { hz: 1000, on: false, gain: 0 },
    { hz: 3400, on: true, gain: -24 },
  ]),
];
export const DEFAULT_EQ = EQ_PRESETS[0].settings;

export function bandLimits(band: Band, sampleRate: number) {
  const { min, max } = EQ_FILTERS[band];
  return { min, max: Math.min(max, Math.floor(sampleRate * 0.499)) };
}

function eqGain(value: number, band: Band) {
  return Math.max(
    EQ_FILTERS[band].minGain,
    Math.min(EQ_LIMIT, Math.round(value * 10) / 10),
  );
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
  bands[band].gain = eqGain(bands[band].gain, band);
  return { ...settings, bands };
}

export function availableBands(settings: EqSettings, sampleRate: number) {
  return BANDS.map((band) => {
    const { min, max } = bandLimits(band, sampleRate);
    return {
      ...settings.bands[band],
      hz: Math.max(min, Math.min(max, settings.bands[band].hz)),
      on:
        settings.enabled &&
        settings.bands[band].on &&
        max >= min &&
        settings.bands[band].gain !== 0,
    };
  });
}

type Biquad = readonly [number, number, number, number, number];

export function eqCoefficients(settings: EqSettings, sampleRate: number) {
  const bands = availableBands(settings, sampleRate);
  return BANDS.map((band): Biquad | null => {
    if (!bands[band].on) return null;
    const omega = (2 * Math.PI * bands[band].hz) / sampleRate;
    const c = Math.cos(omega);
    const a = 10 ** (bands[band].gain / 40);
    if (band === 1) {
      const alpha = Math.sin(omega) / 2;
      const a0 = 1 + alpha / a;
      return [
        (1 + alpha * a) / a0,
        (-2 * c) / a0,
        (1 - alpha * a) / a0,
        (-2 * c) / a0,
        (1 - alpha / a) / a0,
      ];
    }
    // RBJ shelves at S = 1, the slope used by Web Audio.
    const sign = band === 0 ? 1 : -1;
    const edge = (a + 1) * c;
    const tilt = sign * (a - 1) * c;
    const beta = Math.sqrt(2 * a) * Math.sin(omega);
    const a0 = a + 1 + tilt + beta;
    return [
      (a * (a + 1 - tilt + beta)) / a0,
      (sign * 2 * a * (a - 1 - sign * edge)) / a0,
      (a * (a + 1 - tilt - beta)) / a0,
      (-sign * 2 * (a - 1 + sign * edge)) / a0,
      (a + 1 + tilt - beta) / a0,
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

export function peakAmplitude(samples: Float32Array) {
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  return peak;
}

export function outputGain(
  settings: EqSettings,
  sampleRate: number,
  inputPeak: number,
) {
  const maxBoost = availableBands(settings, sampleRate).reduce(
    (db, band) => db + (band.on ? Math.max(0, band.gain) : 0),
    0,
  );
  return maxBoost === 0
    ? 1
    : Math.min(1, OUTPUT_KNEE / (inputPeak * 10 ** (maxBoost / 20)));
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
  inputPeak: number,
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
  const gain = outputGain(settings, rate, inputPeak);
  for (let i = 0; i < output.length; i++)
    output[i] = limitSample(window[start - warmup + i] * gain);
}
