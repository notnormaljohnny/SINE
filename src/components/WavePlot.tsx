import { useEffect, useId, useMemo, useRef } from 'react';

export const WAVE_COLORS = [
  '#075a9c',
  '#99530d',
  '#7043a8',
  '#a32f55',
  '#176653',
];
const milliseconds = new Intl.NumberFormat('cs-CZ', {
  maximumFractionDigits: 2,
});
const amplitudeFill = 0.45;
const amplitude = new Intl.NumberFormat('cs-CZ', {
  maximumSignificantDigits: 4,
});
const smallAmplitude = new Intl.NumberFormat('cs-CZ', {
  notation: 'scientific',
  maximumSignificantDigits: 4,
});
interface Trace {
  samples: Float32Array;
  color: string;
  lineWidth?: number;
  frequencyHz?: number;
}

export default function WavePlot({
  traces,
  duration,
  label,
  scale,
  compact = false,
}: {
  traces: readonly Trace[];
  duration: number;
  label: string;
  scale?: number;
  compact?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const scaleDescription = useId();
  const verticalScale = useMemo(() => {
    if (scale !== undefined) return scale;
    let peak = 0;
    for (const { samples } of traces) {
      for (const value of samples) peak = Math.max(peak, Math.abs(value));
    }
    return peak || 1;
  }, [traces, scale]);
  const axisLimit = verticalScale / (2 * amplitudeFill);
  const limitLabel = (axisLimit < 0.001 ? smallAmplitude : amplitude).format(
    axisLimit,
  );
  const scaleLabel =
    scale === undefined
      ? `individuální automatické měřítko Y · rozsah −${limitLabel} až +${limitLabel}`
      : 'společné měřítko Y';
  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;

    const draw = () => {
      const ratio = window.devicePixelRatio || 1;
      const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
      const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      context.clearRect(0, 0, width, height);
      context.strokeStyle = '#bcbcbc';
      context.lineWidth = ratio;
      context.beginPath();
      context.moveTo(0, height / 2);
      context.lineTo(width, height / 2);
      context.stroke();

      const y = (value: number) =>
        height / 2 - (value / verticalScale) * height * amplitudeFill;
      for (const { samples, color, lineWidth = 1, frequencyHz } of traces) {
        const cssWidth = Math.max(1, canvas.clientWidth);
        const dense =
          frequencyHz !== undefined && frequencyHz * duration * 4 > cssWidth;
        const columns = Math.min(dense ? cssWidth : width, samples.length);
        context.strokeStyle = color;
        context.lineWidth = ratio * lineWidth;
        context.beginPath();
        for (let column = 0; column < columns; column++) {
          const start = Math.floor((column * samples.length) / columns);
          const end = Math.floor(((column + 1) * samples.length) / columns);
          let min = samples[start];
          let max = min;
          for (let frame = start + 1; frame < end; frame++) {
            min = Math.min(min, samples[frame]);
            max = Math.max(max, samples[frame]);
          }
          const x = (column * (width - 1)) / Math.max(1, columns - 1);
          if (dense) {
            context.moveTo(x, y(min));
            context.lineTo(x, y(max));
          } else {
            if (column === 0) context.moveTo(x, y(min));
            else context.lineTo(x, y(min));
            if (max !== min) context.lineTo(x, y(max));
          }
        }
        context.stroke();
      }
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [traces, verticalScale, duration]);

  return (
    <figure className={compact ? 'waveform waveform--compact' : 'waveform'}>
      <figcaption>
        {label} · <span id={scaleDescription}>{scaleLabel}</span>
      </figcaption>
      <canvas
        ref={ref}
        role="img"
        aria-label={label}
        aria-describedby={scaleDescription}
      />
      <div className="waveform-axis" aria-label="Čas v milisekundách">
        <span>0 ms</span>
        <span>{milliseconds.format(duration * 500)} ms</span>
        <span>{milliseconds.format(duration * 1000)} ms</span>
      </div>
    </figure>
  );
}
