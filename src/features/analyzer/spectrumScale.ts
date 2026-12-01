export const MIN_HZ = 20;
export const MIN_DB = -80;

export function frequencyAt(ratio: number, maxHz: number) {
  return MIN_HZ * (maxHz / MIN_HZ) ** Math.max(0, Math.min(1, ratio));
}

export function frequencyRatio(hz: number, maxHz: number) {
  return Math.log(hz / MIN_HZ) / Math.log(maxHz / MIN_HZ);
}

export function nearestBin(
  hz: number,
  binWidth: number,
  first: number,
  last: number,
) {
  return Math.max(first, Math.min(last, Math.round(hz / binWidth)));
}

const axisHz = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 2 });
const decibels = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 1 });

export function formatFrequency(hz: number, binWidth?: number) {
  const scale = hz >= 1000 ? 1000 : 1;
  const unit = scale === 1000 ? 'kHz' : 'Hz';
  if (!binWidth) return `${axisHz.format(hz / scale)} ${unit}`;
  // Round to the decade of the bin spacing, without implying 1 Hz resolution.
  const increment = 10 ** Math.floor(Math.log10(binWidth));
  const digits = Math.max(
    0,
    Math.min(6, Math.round(Math.log10(scale / increment))),
  );
  const rounded = Math.round(hz / increment) * increment;
  return `≈ ${(rounded / scale).toFixed(digits).replace('.', ',')} ${unit}`;
}

export function toDbfs(amplitude: number) {
  return 20 * Math.log10(amplitude);
}

export function formatDbfs(amplitude: number) {
  return amplitude > 0
    ? `${decibels.format(toDbfs(amplitude))} dBFS`
    : '−∞ dBFS (ticho)';
}
