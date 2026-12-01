import { useEffect, useRef } from 'react';
import type { PcmPreview } from '../../audio/pcmCapture';
import { MAX_RECORDING_SECONDS, type PcmSignal } from '../../dsp/pcm';
import {
  amplitudeScale,
  createPcmEnvelope,
  samplePeak,
  WAVEFORM_BINS,
  type Peak,
} from './waveformData';

export default function Waveform({
  live = false,
  analyser,
  pcm,
  preview,
}: {
  live?: boolean;
  analyser?: AnalyserNode;
  pcm?: PcmSignal;
  preview?: PcmPreview;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const samples = preview?.samples ?? pcm?.channels[0];
    const totalFrames = Math.floor(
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
      context.strokeStyle = '#52717b';
      context.stroke();

      const scale = analyser ? amplitudeScale(history) : envelope.scale;
      const step = width / columns;
      const y = (value: number) => height / 2 - (value / scale) * height * 0.44;
      context.beginPath();
      context.strokeStyle = '#8ceadc';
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
  }, [analyser, pcm, preview]);

  return (
    <figure className="waveform">
      <figcaption>
        {live
          ? analyser
            ? 'Živý náhled z analyzéru'
            : 'Živý průběh zachycených vzorků'
          : 'Časový průběh celé nahrávky'}
        {' · automatické měřítko amplitudy'}
      </figcaption>
      <canvas ref={ref} aria-hidden="true" />
      <div className="waveform-axis" aria-label="Čas od 0 do 5 sekund">
        {Array.from({ length: 6 }, (_, index) => (
          <span key={index}>{index} s</span>
        ))}
      </div>
    </figure>
  );
}
