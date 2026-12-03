import { useEffect, useId, useRef } from 'react';

export const WAVE_COLORS = [
  '#8ceadc',
  '#f5cd7a',
  '#b7a5ff',
  '#ffa79a',
  '#9fbfff',
];
const milliseconds = new Intl.NumberFormat('cs-CZ', {
  maximumFractionDigits: 2,
});
interface Trace {
  samples: Float32Array;
  color: string;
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
  const scaleLabel =
    scale === undefined
      ? 'individuální automatické měřítko Y'
      : 'společné měřítko Y';
  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;

    let peak = 0;
    if (scale === undefined) {
      for (const { samples } of traces) {
        for (const value of samples) peak = Math.max(peak, Math.abs(value));
      }
    }
    const verticalScale = scale ?? (peak || 1);

    const draw = () => {
      const ratio = window.devicePixelRatio || 1;
      const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
      const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      context.clearRect(0, 0, width, height);
      context.strokeStyle = '#52717b';
      context.lineWidth = ratio;
      context.beginPath();
      context.moveTo(0, height / 2);
      context.lineTo(width, height / 2);
      context.stroke();

      const y = (value: number) =>
        height / 2 - (value / verticalScale) * height * 0.45;
      for (const { samples, color } of traces) {
        const columns = Math.min(width, samples.length);
        context.strokeStyle = color;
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
          if (column === 0) context.moveTo(x, y(min));
          else context.lineTo(x, y(min));
          if (max !== min) context.lineTo(x, y(max));
        }
        context.stroke();
      }
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [traces, scale]);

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
