import { chartPalette, useTheme } from '../../shell/theme';
import { useEffect, useRef, type PointerEvent } from 'react';
import type { PlaybackPosition } from '../../audio/playback';
import type { PcmPreview } from '../../audio/pcmCapture';
import { MAX_RECORDING_SECONDS, type PcmSignal } from '../../dsp/pcm';
import {
  amplitudeScale,
  createPcmEnvelope,
  samplePeak,
  WAVEFORM_BINS,
  type Peak,
} from './waveformData';

const formatSeconds = new Intl.NumberFormat('cs-CZ', {
  maximumFractionDigits: 3,
});

export default function Waveform({
  live = false,
  analyser,
  pcm,
  preview,
  position,
  offset = 0,
  onSeek,
  selection,
}: {
  live?: boolean;
  analyser?: AnalyserNode;
  pcm?: PcmSignal;
  preview?: PcmPreview;
  position?: PlaybackPosition;
  offset?: number;
  onSeek?: (seconds: number) => void;
  selection?: {
    start: number;
    length: number;
    move: (start: number) => void;
  };
}) {
  const theme = useTheme();
  const ref = useRef<HTMLCanvasElement>(null);
  const slider = useRef<HTMLInputElement>(null);
  const grab = useRef<{ pointerId: number; offset: number } | null>(null);

  function moveSelection(event: PointerEvent<HTMLDivElement>, begin: boolean) {
    if (!pcm || !selection) return;
    if (
      begin
        ? event.button !== 0 || grab.current
        : grab.current?.pointerId !== event.pointerId
    )
      return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    const frame = ((event.clientX - rect.left) / rect.width) * pcm.frameCount;
    if (begin) {
      const inside =
        frame >= selection.start && frame <= selection.start + selection.length;
      grab.current = {
        pointerId: event.pointerId,
        offset: inside ? frame - selection.start : selection.length / 2,
      };
      event.currentTarget.setPointerCapture(event.pointerId);
      if (inside) return;
    }
    selection.move(frame - (grab.current?.offset ?? 0));
  }

  useEffect(() => {
    const input = slider.current;
    if (!input) return;
    input.value = String(offset);
    if (!position) return;
    let frame: number;
    function follow() {
      const current = position?.();
      if (current == null || !input) return;
      input.value = String(current);
      frame = requestAnimationFrame(follow);
    }
    frame = requestAnimationFrame(follow);
    return () => cancelAnimationFrame(frame);
  }, [offset, position]);

  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const ink = chartPalette();
    const axisColor = ink('plot-axis');
    const traceColor = ink('data-1');
    const samples = preview?.samples ?? pcm?.channels[0];
    const totalFrames =
      pcm?.frameCount ??
      Math.floor(
        MAX_RECORDING_SECONDS * (preview?.sampleRate ?? pcm?.sampleRate ?? 1),
      );
    const history: (Peak | undefined)[] = [];
    const analysed = analyser && new Float32Array(analyser.fftSize);
    const started = performance.now();
    let envelope: ReturnType<typeof createPcmEnvelope> | undefined;
    let lastFrames = -1;
    let pending: number | undefined;

    function draw(
      canvas: HTMLCanvasElement,
      context: CanvasRenderingContext2D,
    ) {
      const ratio = window.devicePixelRatio || 1;
      const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
      const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
      const frames = preview?.frameCount ?? pcm?.frameCount ?? 0;
      const columns = analyser ? WAVEFORM_BINS : Math.min(width, totalFrames);
      const resized = canvas.width !== width || canvas.height !== height;
      if (!analyser && envelope && !resized && frames === lastFrames) return;
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      if (!envelope || resized)
        envelope = createPcmEnvelope(totalFrames, columns);
      if (samples) envelope.append(samples, frames);
      lastFrames = frames;

      context.clearRect(0, 0, width, height);
      context.beginPath();
      context.moveTo(0, height / 2);
      context.lineTo(width, height / 2);
      context.lineWidth = ratio;
      context.strokeStyle = axisColor;
      context.stroke();

      const scale = analyser ? amplitudeScale(history) : envelope.scale;
      const step = width / columns;
      const y = (value: number) => height / 2 - (value / scale) * height * 0.44;
      context.beginPath();
      context.strokeStyle = traceColor;
      context.lineWidth = step;
      for (
        let column = 0;
        column < (analyser ? history.length : envelope.filled);
        column++
      ) {
        const peak = history[column];
        if (analyser && !peak) continue;
        const low = peak?.min ?? envelope.minimum[column];
        const high = peak?.max ?? envelope.maximum[column];
        const x = (column + 0.5) * step;
        context.moveTo(x, y(low));
        // A single-valued bin still needs a visible mark.
        context.lineTo(low === high ? x + step / 2 : x, y(high));
      }
      context.stroke();
    }

    function animate() {
      if (analyser && analysed) {
        analyser.getFloatTimeDomainData(analysed);
        const elapsed = (performance.now() - started) / 1000;
        const index = Math.min(
          WAVEFORM_BINS - 1,
          Math.floor((elapsed / MAX_RECORDING_SECONDS) * WAVEFORM_BINS),
        );
        const peak = samplePeak(analysed);
        const previous = history[index];
        history[index] = previous
          ? {
              min: Math.min(previous.min, peak.min),
              max: Math.max(previous.max, peak.max),
            }
          : peak;
      }
      pending = undefined;
      schedule();
    }

    const render = () => draw(canvas, context);
    function schedule() {
      render();
      if (preview || analyser) pending = requestAnimationFrame(animate);
    }

    if (analyser) animate();
    else schedule();
    const observer = new ResizeObserver(render);
    observer.observe(canvas);
    return () => {
      if (pending !== undefined) cancelAnimationFrame(pending);
      observer.disconnect();
    };
  }, [analyser, pcm, preview, theme]);

  return (
    <figure className="waveform">
      <figcaption>
        {live
          ? analyser
            ? 'Živý náhled z analyzéru'
            : 'Živý průběh zachycených vzorků'
          : selection
            ? 'Výběr úseku z celé nahrávky'
            : 'Časový průběh celé nahrávky'}
        {' · automatické měřítko amplitudy'}
      </figcaption>
      <div className="waveform-plot">
        <canvas ref={ref} aria-hidden="true" />
        {pcm && selection && (
          <div
            className="analysis-timeline"
            onPointerDown={(event) => moveSelection(event, true)}
            onPointerMove={(event) => moveSelection(event, false)}
            onLostPointerCapture={(event) => {
              if (grab.current?.pointerId === event.pointerId)
                grab.current = null;
            }}
          >
            <div
              className="analysis-window"
              role="slider"
              tabIndex={0}
              aria-label="Začátek analyzovaného úseku"
              aria-valuemin={0}
              aria-valuemax={
                (pcm.frameCount - selection.length) / pcm.sampleRate
              }
              aria-valuenow={selection.start / pcm.sampleRate}
              aria-valuetext={`${formatSeconds.format(selection.start / pcm.sampleRate)} s`}
              onKeyDown={(event) => {
                const step = Math.max(1, Math.round(pcm.sampleRate / 1000));
                const starts: Record<string, number> = {
                  ArrowLeft: selection.start - step,
                  ArrowDown: selection.start - step,
                  ArrowRight: selection.start + step,
                  ArrowUp: selection.start + step,
                  PageDown: selection.start - selection.length,
                  PageUp: selection.start + selection.length,
                  Home: 0,
                  End: pcm.frameCount - selection.length,
                };
                if (!Object.hasOwn(starts, event.key)) return;
                event.preventDefault();
                selection.move(starts[event.key]);
              }}
              style={{
                left: `${(100 * selection.start) / pcm.frameCount}%`,
                width: `${(100 * selection.length) / pcm.frameCount}%`,
              }}
            />
          </div>
        )}
        {pcm && onSeek && (
          <input
            ref={slider}
            className="waveform-seek"
            type="range"
            min={0}
            max={pcm.duration}
            step="any"
            defaultValue={offset}
            onChange={(event) => onSeek(event.currentTarget.valueAsNumber)}
            aria-label="Pozice přehrávání v sekundách"
          />
        )}
      </div>
      <div
        className="waveform-axis"
        aria-label={
          pcm ? 'Čas nahrávky' : `Čas od 0 do ${MAX_RECORDING_SECONDS} sekund`
        }
      >
        {(pcm
          ? [0, pcm.duration / 2, pcm.duration]
          : Array.from(
              { length: 6 },
              (_, index) => (index * MAX_RECORDING_SECONDS) / 5,
            )
        ).map((index) => (
          <span key={index}>{formatSeconds.format(index)} s</span>
        ))}
      </div>
    </figure>
  );
}
