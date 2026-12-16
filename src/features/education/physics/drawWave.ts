import { displacementLimit, sampleWave, type Wave } from './waveModel';

const LEFT_MARGIN = 44;
const RIGHT_MARGIN = 18;
const MIN_CANVAS_WIDTH = 100;
const PARTICLES_PER_WAVELENGTH = 10;
// At full compression, particle centers remain at least 75% of this
// spacing apart. Even the highlighted radius is capped at 32% of spacing.
const MIN_PARTICLE_SPACING = 3;
const MAX_PARTICLE_COLUMNS = 180;
const MIN_CURVE_PIXELS_PER_WAVELENGTH = 12;

export function waveRenderLayout(
  waveCount: number | null,
  canvasWidth: number,
) {
  if (waveCount === null || canvasWidth < MIN_CANVAS_WIDTH)
    return { particleColumns: 0, spatialCurve: false };
  const plotWidth = canvasWidth - LEFT_MARGIN - RIGHT_MARGIN;
  const capacity = Math.min(
    MAX_PARTICLE_COLUMNS,
    Math.floor(plotWidth / MIN_PARTICLE_SPACING),
  );
  const minimum = Math.ceil(waveCount * PARTICLES_PER_WAVELENGTH - 1e-9);
  return {
    particleColumns:
      minimum <= capacity ? Math.min(capacity, Math.max(60, minimum)) : 0,
    spatialCurve: waveCount * MIN_CURVE_PIXELS_PER_WAVELENGTH <= plotWidth,
  };
}

const pressure = '#075a9c';
const probeColor = '#176653';
const tracked = '#8b4800';
const metric = new Intl.NumberFormat('cs-CZ', { maximumSignificantDigits: 3 });

function prepare(canvas: HTMLCanvasElement) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const ratio = window.devicePixelRatio || 1;
  const pixelsX = Math.round(width * ratio);
  const pixelsY = Math.round(height * ratio);
  const context = canvas.getContext('2d');
  if (!context || width < MIN_CANVAS_WIDTH || height < 60) return;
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
  extent: number,
  particleColumns: number,
  probe: number,
  time: number,
  highlight: boolean,
) {
  const plot = prepare(canvas);
  if (!plot) return;
  const { context, left, right, height } = plot;
  const scale = (right - left) / extent;
  const axis = height - 19;
  const membrane =
    left - 12 + 6 * wave.amplitude * Math.sin(2 * Math.PI * wave.hz * time);
  context.fillStyle = '#343434';
  context.fillRect(left - 24, 35, 9, height - 75);
  context.fillRect(membrane, 26, 4, height - 57);
  if (wave.wavelength === null) return;
  line(context, '#777', left, axis, right, axis);
  line(context, '#777', right, axis, right - 6, axis - 4);
  line(context, '#777', right, axis, right - 6, axis + 4);
  const marker = left + probe * scale;
  line(context, probeColor, marker, 12, marker, axis);
  dot(context, probeColor, marker, 12, 4);
  if (particleColumns === 0) return;

  const spacing = extent / particleColumns;
  const limit = displacementLimit(wave.wavelength, spacing);
  const spacingPixels = spacing * scale;
  const radius = Math.min(2, spacingPixels * 0.2);
  const trackedRadius = Math.min(3, spacingPixels * 0.32);
  const trackedColumns = [0.18, 0.5, 0.78].map((fraction) =>
    Math.floor(particleColumns * fraction),
  );
  for (let column = 0; column < particleColumns; column++) {
    const x = (column + 0.5) * spacing;
    const sampled = sampleWave(wave, x, time, limit)!;
    const follow = highlight && trackedColumns.includes(column);
    for (let row = 0; row < 3; row++) {
      const y = 33 + (row * (height - 72)) / 2;
      if (follow) {
        const equilibrium = left + x * scale;
        line(context, '#c3a887', equilibrium, y - 5, equilibrium, y + 5);
      }
      dot(
        context,
        follow ? tracked : '#505862',
        left + (x + sampled.displacement) * scale,
        y,
        follow ? trackedRadius : radius,
      );
    }
  }
}

export function drawSignal(
  canvas: HTMLCanvasElement,
  valueAt: (ratio: number) => number,
  domain: number,
  marker: number,
  timeline = false,
  wavelength?: number,
) {
  const plot = prepare(canvas);
  if (!plot) return;
  const { context, left, right, height } = plot;
  const top = 24;
  const bottom = height - 23;
  const yAt = (value: number) => top + ((1 - value) * (bottom - top)) / 2;
  const width = right - left;

  context.textAlign = 'right';
  context.textBaseline = 'middle';
  for (const amplitude of [1, 0, -1]) {
    const y = yAt(amplitude);
    line(context, amplitude === 0 ? '#aaa' : '#e1e1e1', left, y, right, y);
    context.fillStyle = '#444';
    context.fillText(amplitude > 0 ? '+1' : String(amplitude), left - 6, y);
  }

  const ticks = width < 330 ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1];
  context.textBaseline = 'top';
  for (const ratio of ticks) {
    const x = left + ratio * width;
    line(context, '#e1e1e1', x, top, x, bottom);
    const value = timeline ? (ratio - 1) * domain : ratio * domain;
    context.textAlign = ratio === 1 ? 'right' : ratio === 0 ? 'left' : 'center';
    context.fillStyle = '#444';
    context.fillText(
      metric.format(value) + (ratio === 1 ? (timeline ? ' ms' : ' m') : ''),
      x,
      bottom + 5,
    );
  }

  if (wavelength !== undefined && wavelength <= domain) {
    const end = left + (wavelength / domain) * width;
    line(context, '#666', left, 16, end, 16);
    line(context, '#666', left, 13, left, 19);
    line(context, '#666', end, 13, end, 19);
    context.textAlign = 'center';
    context.fillText('λ', (left + end) / 2, 0);
  }

  context.strokeStyle = pressure;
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

  const x = left + marker * width;
  line(context, probeColor, x, top, x, bottom);
  dot(context, probeColor, x, yAt(valueAt(marker)), 4);
}
