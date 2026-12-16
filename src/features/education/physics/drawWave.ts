import { sampleWave, TAU, type Wave } from './waveModel';

const LEFT_MARGIN = 44;
const RIGHT_MARGIN = 18;
const MIN_CANVAS_WIDTH = 100;
const PREFERRED_COLUMNS = 60;
const MIN_READABLE_COLUMNS = 24;
const MIN_PARTICLE_SPACING = 3;

export function waveRenderLayout(canvasWidth: number) {
  const capacity = Math.floor(
    (canvasWidth - LEFT_MARGIN - RIGHT_MARGIN) / MIN_PARTICLE_SPACING,
  );
  return {
    particleColumns:
      capacity < MIN_READABLE_COLUMNS
        ? 0
        : Math.min(PREFERRED_COLUMNS, capacity),
    spatialCurve: canvasWidth >= MIN_CANVAS_WIDTH,
  };
}

export function representativePoints(columns: number, extent: number) {
  return Array.from({ length: columns }, (_, id) => ({
    id,
    x: ((id + 0.5) * extent) / columns,
  }));
}

export function particleRadii(spacingPixels: number) {
  return {
    regular: Math.min(2, spacingPixels * 0.2),
    tracked: Math.min(3, spacingPixels * 0.32),
  };
}

const metric = new Intl.NumberFormat('cs-CZ', { maximumSignificantDigits: 3 });

function prepare(canvas: HTMLCanvasElement) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (width < MIN_CANVAS_WIDTH || height < 60) {
    // Changing the backing width clears the old frame; CSS controls layout.
    if (canvas.width !== 1) canvas.width = 1;
    return;
  }
  const ratio = window.devicePixelRatio || 1;
  const pixelsX = Math.round(width * ratio);
  const pixelsY = Math.round(height * ratio);
  const context = canvas.getContext('2d');
  if (!context) return;
  if (canvas.width !== pixelsX) canvas.width = pixelsX;
  if (canvas.height !== pixelsY) canvas.height = pixelsY;
  context.setTransform(pixelsX / width, 0, 0, pixelsY / height, 0, 0);
  context.clearRect(0, 0, width, height);
  context.font = '12px system-ui, sans-serif';
  return { context, left: LEFT_MARGIN, right: width - RIGHT_MARGIN, height };
}

function line(
  context: CanvasRenderingContext2D,
  color: string,
  x: number,
  y: number,
  endX: number,
  endY: number,
) {
  context.strokeStyle = color;
  context.beginPath();
  context.moveTo(x, y);
  context.lineTo(endX, endY);
  context.stroke();
}

function dot(
  context: CanvasRenderingContext2D,
  color: string,
  x: number,
  y: number,
  radius: number,
) {
  context.fillStyle = color;
  context.beginPath();
  context.arc(x, y, radius, 0, 2 * Math.PI);
  context.fill();
}

export function drawParticles(
  canvas: HTMLCanvasElement,
  wave: Wave,
  points: ReturnType<typeof representativePoints>,
  probe: number | undefined,
  time: number,
  highlight: boolean | number,
  ink: (token: string) => string,
) {
  const plot = prepare(canvas);
  if (!plot) return;
  const { context, left, right, height } = plot;
  const axis = height - 19;
  const probeColor = ink('data-3');
  const axisColor = ink('plot-axis');
  const tracked = ink('data-4');
  const particle = ink('plot-text');
  const membrane =
    left - 12 + 6 * wave.amplitude * Math.sin(TAU * wave.hz * time);
  context.fillStyle = ink('plot-neutral');
  context.fillRect(left - 24, 35, 9, height - 75);
  context.fillRect(membrane, 26, 4, height - 57);
  if (wave.extent === null) return;
  const scale = (right - left) / wave.extent;
  line(context, axisColor, left, axis, right, axis);
  line(context, axisColor, right, axis, right - 6, axis - 4);
  line(context, axisColor, right, axis, right - 6, axis + 4);
  if (probe !== undefined) {
    const marker = left + probe * scale;
    line(context, probeColor, marker, 12, marker, axis);
    dot(context, probeColor, marker, 12, 4);
  }
  if (!points.length) return;

  const radii = particleRadii((right - left) / points.length);
  const trackedColumns = [0.18, 0.5, 0.78].map((fraction) =>
    Math.floor(points.length * fraction),
  );
  for (const { id, x } of points) {
    const sampled = sampleWave(wave, x, time)!;
    for (let row = 0; row < 3; row++) {
      const follow =
        typeof highlight === 'number'
          ? row === 1 && id === highlight
          : highlight && trackedColumns.includes(id);
      const y = 33 + (row * (height - 72)) / 2;
      if (follow) {
        const equilibrium = left + x * scale;
        line(context, axisColor, equilibrium, y - 5, equilibrium, y + 5);
      }
      dot(
        context,
        follow ? tracked : particle,
        left + (x + sampled.displacement) * scale,
        y,
        follow ? radii.tracked : radii.regular,
      );
    }
  }
}

export function drawSignal(
  canvas: HTMLCanvasElement,
  ink: (token: string) => string,
  valueAt: (ratio: number) => number,
  domain: number,
  marker: number | undefined,
  timeline = false,
  wavelength?: number,
) {
  const plot = prepare(canvas);
  if (!plot) return;
  const { context, left, right, height } = plot;
  const axisColor = ink('plot-axis');
  const gridColor = ink('plot-grid');
  const text = ink('plot-text');
  const probeColor = ink('data-3');
  const top = 24;
  const bottom = height - 23;
  const yAt = (value: number) => top + ((1 - value) * (bottom - top)) / 2;
  const width = right - left;

  context.textAlign = 'right';
  context.textBaseline = 'middle';
  for (const amplitude of [1, 0, -1]) {
    const y = yAt(amplitude);
    line(context, amplitude === 0 ? axisColor : gridColor, left, y, right, y);
    context.fillStyle = text;
    context.fillText(amplitude > 0 ? '+1' : String(amplitude), left - 6, y);
  }

  const ticks = width < 330 ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1];
  context.textBaseline = 'top';
  for (const ratio of ticks) {
    const x = left + ratio * width;
    line(context, gridColor, x, top, x, bottom);
    const value = timeline ? (ratio - 1) * domain : ratio * domain;
    context.textAlign = ratio === 1 ? 'right' : ratio === 0 ? 'left' : 'center';
    context.fillStyle = text;
    context.fillText(
      metric.format(value) + (ratio === 1 ? (timeline ? ' ms' : ' m') : ''),
      x,
      bottom + 5,
    );
  }

  if (wavelength !== undefined && wavelength <= domain) {
    const end = left + (wavelength / domain) * width;
    line(context, axisColor, left, 16, end, 16);
    line(context, axisColor, left, 13, left, 19);
    line(context, axisColor, end, 13, end, 19);
    context.textAlign = 'center';
    context.fillText('λ', (left + end) / 2, 0);
  }

  context.strokeStyle = ink('data-1');
  context.lineWidth = 2;
  context.beginPath();
  const segments = Math.ceil(width);
  for (let i = 0; i <= segments; i++) {
    const ratio = i / segments;
    const x = left + ratio * width;
    const y = yAt(valueAt(ratio));
    if (i === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
  context.stroke();
  context.lineWidth = 1;

  if (marker !== undefined) {
    const x = left + marker * width;
    line(context, probeColor, x, top, x, bottom);
    dot(context, probeColor, x, yAt(valueAt(marker)), 4);
  }
}
