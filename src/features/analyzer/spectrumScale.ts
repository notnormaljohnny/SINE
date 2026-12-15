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

const TOOLTIP_INSET = 4;
const PROBE_GAP = 10;

export function tooltipHorizontal(
  plotWidth: number,
  cursorX: number,
  binX: number,
) {
  const preferred = Math.max(0, Math.min(224, plotWidth - 2 * TOOLTIP_INSET));
  const rightStart = Math.max(cursorX, binX) + PROBE_GAP;
  const leftEnd = Math.min(cursorX, binX) - PROBE_GAP;
  const rightRoom = plotWidth - TOOLTIP_INSET - rightStart;
  const leftRoom = leftEnd - TOOLTIP_INSET;
  const right =
    rightRoom >= preferred || (leftRoom < preferred && rightRoom >= leftRoom);
  const room = right ? rightRoom : leftRoom;
  if (room >= Math.min(100, preferred)) {
    const width = Math.min(preferred, room);
    return { width, left: right ? rightStart : leftEnd - width, beside: true };
  }

  return {
    width: preferred,
    left: Math.max(
      TOOLTIP_INSET,
      Math.min(plotWidth - preferred - TOOLTIP_INSET, cursorX - preferred / 2),
    ),
    beside: false,
  };
}

export function tooltipTop(
  plotHeight: number,
  cursorY: number,
  binY: number,
  height: number,
  beside: boolean,
) {
  const nearCursor = cursorY - height / 2;
  const preferred = beside
    ? nearCursor
    : Math.min(nearCursor, binY - height - PROBE_GAP);
  return Math.max(
    TOOLTIP_INSET,
    Math.min(plotHeight - height - TOOLTIP_INSET, preferred),
  );
}

export function spectrumY(amplitude: number, height: number) {
  return Math.max(
    0.5,
    Math.min(height - 0.5, (toDbfs(amplitude) / MIN_DB) * height),
  );
}

export function amplitudeAtFrequency(
  levels: Float64Array,
  hz: number,
  binWidth: number,
) {
  const bin = hz / binWidth;
  const lower = Math.floor(bin);
  const fraction = bin - lower;
  const a = levels[lower];
  const b = levels[Math.min(lower + 1, levels.length - 1)];
  return a + (b - a) * fraction;
}
