import { useEffect, useMemo, useRef } from 'react';
import { MAX_RECORDING_SECONDS, type PcmSignal } from '../../dsp/pcm';
import {
  amplitudeScale,
  pcmPeaks,
  samplePeak,
  WAVEFORM_BINS,
  type Peak,
} from './waveformData';

export default function Waveform({
  live = false,
  analyser,
  pcm,
}: {
  live?: boolean;
  analyser?: AnalyserNode;
  pcm?: PcmSignal;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const peaks = useMemo(
    () =>
      pcm
        ? pcmPeaks(
            pcm.channels[0],
            Math.floor(MAX_RECORDING_SECONDS * pcm.sampleRate),
          )
        : [],
    [pcm],
  );

  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const history: (Peak | undefined)[] = [];
    const data = analyser && new Float32Array(analyser.fftSize);
    const started = performance.now();

    function draw() {
      if (!canvas || !context) return;
      const ratio = window.devicePixelRatio || 1;
      const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
      const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      context.clearRect(0, 0, width, height);
      context.beginPath();
      context.moveTo(0, height / 2);
      context.lineTo(width, height / 2);
      context.lineWidth = ratio;
      context.strokeStyle = '#52717b';
      context.stroke();

      const visible = analyser ? history : peaks;
      const scale = amplitudeScale(visible);
      const y = (value: number) => height / 2 - (value / scale) * height * 0.44;
      context.beginPath();
      context.strokeStyle = '#8ceadc';
      context.lineWidth = Math.max(ratio, width / WAVEFORM_BINS);
      visible.forEach((peak, index) => {
        if (!peak) return;
        const x = ((index + 0.5) * width) / WAVEFORM_BINS;
        context.moveTo(x, y(peak.min));
        context.lineTo(x, Math.min(height, Math.max(y(peak.max), 0)));
        if (peak.min === peak.max) context.lineTo(x + 1, y(peak.max));
      });
      context.stroke();
    }

    let frame = 0;
    function animate() {
      if (!analyser || !data) return;
      analyser.getFloatTimeDomainData(data);
      const elapsed = (performance.now() - started) / 1000;
      const index = Math.min(
        WAVEFORM_BINS - 1,
        Math.floor((elapsed / MAX_RECORDING_SECONDS) * WAVEFORM_BINS),
      );
      const peak = samplePeak(data);
      const previous = history[index];
      history[index] = previous
        ? {
            min: Math.min(previous.min, peak.min),
            max: Math.max(previous.max, peak.max),
          }
        : peak;
      draw();
      frame = requestAnimationFrame(animate);
    }

    if (analyser) animate();
    else draw();
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => {
      if (analyser) cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [analyser, peaks]);

  return (
    <figure className="waveform">
      <figcaption>
        {live
          ? analyser
            ? 'Živý náhled z analyzéru'
            : 'Živý průběh zachycených vzorků'
          : 'Časový průběh celé nahrávky'}{' '}
        · automatické měřítko amplitudy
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
